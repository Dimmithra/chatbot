import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { selectQuestionSchema } from "@/lib/validators";
import { rateLimiter, getClientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipLimit = rateLimiter.check(`select_ip:${ip}`, 60, 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parseResult = selectQuestionSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid selection." },
        { status: 400 }
      );
    }

    const { sessionId, faqId } = parseResult.data;

    const sessionLimit = rateLimiter.check(`select_session:${sessionId}`, 30, 60 * 1000);
    if (!sessionLimit.success) {
      return NextResponse.json(
        { error: "You are selecting questions too quickly. Please wait a moment." },
        { status: 429 }
      );
    }

    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        company: {
          select: { id: true, isActive: true },
        },
      },
    });

    if (!session || !session.company || !session.company.isActive) {
      return NextResponse.json(
        { error: "Chat session is invalid or unavailable." },
        { status: 404 }
      );
    }

    // Verify FAQ belongs to the session's company and is active
    const faq = await prisma.faq.findFirst({
      where: {
        id: faqId,
        companyId: session.companyId,
        isActive: true,
      },
      include: {
        answers: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            nextFaq: {
              select: {
                id: true,
                question: true,
                category: true,
                sortOrder: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!faq) {
      return NextResponse.json(
        { error: "Selected question is not available." },
        { status: 404 }
      );
    }

    const answersList = faq.answers.map((a) => a.answer);
    const answerOptions = faq.answers.map((a) => ({
      id: a.id,
      answer: a.answer,
      nextFaq:
        a.nextFaq && a.nextFaq.isActive
          ? {
              id: a.nextFaq.id,
              question: a.nextFaq.question,
              category: a.nextFaq.category,
              sortOrder: a.nextFaq.sortOrder,
            }
          : null,
    }));

    // Save ChatInteraction with immutable text snapshots
    const interaction = await prisma.chatInteraction.create({
      data: {
        sessionId: session.id,
        companyId: session.companyId,
        customerId: session.customerId,
        faqId: faq.id,
        questionText: faq.question,
        answersSnapshot: answersList,
      },
    });

    return NextResponse.json({
      interactionId: interaction.id,
      question: faq.question,
      answers: answersList,
      answerOptions,
      createdAt: interaction.createdAt.toISOString(),
    });
  } catch (err) {
    console.error("Error selecting FAQ:", err);
    return NextResponse.json(
      { error: "Failed to process selected question." },
      { status: 500 }
    );
  }
}

