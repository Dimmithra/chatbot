import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { rateLimiter, getClientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimiter.check(`history_ip:${ip}`, 60, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId");

    if (!sessionId) {
      return NextResponse.json(
        { error: "Session ID parameter is required." },
        { status: 400 }
      );
    }

    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        customer: {
          select: { name: true, email: true, mobile: true },
        },
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            themeColor: true,
            welcomeMessage: true,
            contactInfo: true,
          },
        },
        interactions: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            faqId: true,
            questionText: true,
            answersSnapshot: true,
            helpful: true,
            createdAt: true,
          },
        },
      },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const questions = await prisma.faq.findMany({
      where: {
        companyId: session.companyId,
        isActive: true,
      },
      select: {
        id: true,
        question: true,
        category: true,
        sortOrder: true,
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({
      sessionId: session.id,
      status: session.status,
      customerName: session.customer.name,
      endedAt: session.endedAt,
      company: session.company,
      questions,
      interactions: session.interactions.map((item) => ({
        id: item.id,
        faqId: item.faqId,
        questionText: item.questionText,
        answers: Array.isArray(item.answersSnapshot)
          ? (item.answersSnapshot as string[])
          : [],
        helpful: item.helpful,
        createdAt: item.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("Error fetching chat history:", err);
    return NextResponse.json(
      { error: "Failed to retrieve chat history." },
      { status: 500 }
    );
  }
}
