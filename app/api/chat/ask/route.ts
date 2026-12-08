import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

const askMessageSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question")
    .max(500, "Question cannot exceed 500 characters"),
});

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does",
  "for", "from", "have", "how", "i", "in", "is", "it", "me", "my", "of",
  "on", "or", "please", "tell", "that", "the", "this", "to", "what",
  "when", "where", "which", "who", "why", "will", "with", "you", "your",
]);

function tokenizeForMatch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parseResult = askMessageSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid question." },
        { status: 400 }
      );
    }

    const { sessionId, message } = parseResult.data;
    const cleanMessage = sanitizeText(message.trim());

    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        company: { select: { id: true, isActive: true, contactInfo: true } },
      },
    });

    if (!session || !session.company || !session.company.isActive) {
      return NextResponse.json(
        { error: "Chat session is invalid or unavailable." },
        { status: 404 }
      );
    }

    const faqs = await prisma.faq.findMany({
      where: { companyId: session.companyId, isActive: true },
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

    const normalizedInput = message.trim().toLowerCase();
    const queryTokens = tokenizeForMatch(message);

    let bestFaq: (typeof faqs)[number] | null = null;
    let bestScore = 0;

    for (const faq of faqs) {
      const qLower = faq.question.toLowerCase();
      const catLower = (faq.category || "").toLowerCase();
      let score = 0;

      if (qLower === normalizedInput) {
        score += 100;
      } else if (
        normalizedInput.length >= 3 &&
        (qLower.includes(normalizedInput) || normalizedInput.includes(qLower))
      ) {
        score += 50;
      } else if (
        normalizedInput.length >= 3 &&
        faq.answers.some((a) => a.answer.toLowerCase().includes(normalizedInput))
      ) {
        score += 30;
      }

      if (queryTokens.length > 0) {
        const qTokens = tokenizeForMatch(faq.question);
        const catTokens = tokenizeForMatch(catLower);
        const aTokens = faq.answers.flatMap((a) => tokenizeForMatch(a.answer));

        const hasTokenMatch = (pool: string[], qt: string) =>
          pool.some(
            (pt) =>
              pt === qt ||
              (qt.length >= 3 &&
                pt.length >= 3 &&
                (pt.startsWith(qt) || qt.startsWith(pt)))
          );

        let qMatches = 0;
        let catMatches = 0;
        let aMatches = 0;
        for (const token of queryTokens) {
          if (hasTokenMatch(qTokens, token)) qMatches++;
          else if (hasTokenMatch(catTokens, token)) catMatches++;
          else if (hasTokenMatch(aTokens, token)) aMatches++;
        }

        score += qMatches * 12 + catMatches * 8 + aMatches * 5;
      }

      if (score > bestScore) {
        bestScore = score;
        bestFaq = faq;
      }
    }

    const matched = Boolean(bestFaq && bestScore >= 8);

    if (matched && bestFaq) {
      const answersList = bestFaq.answers.map((a) => a.answer);
      const answerOptions = bestFaq.answers.map((a) => ({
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

      const interaction = await prisma.chatInteraction.create({
        data: {
          sessionId: session.id,
          companyId: session.companyId,
          customerId: session.customerId,
          faqId: bestFaq.id,
          questionText: cleanMessage,
          answersSnapshot: answersList,
        },
      });

      return NextResponse.json({
        matched: true,
        faqId: bestFaq.id,
        interactionId: interaction.id,
        question: bestFaq.question,
        answers: answersList,
        answerOptions,
        createdAt: interaction.createdAt.toISOString(),
      });
    }

    const contactInfo = session.company.contactInfo?.trim();
    const fallbackMessage = contactInfo
      ? `We couldn't find an exact answer for that in our knowledge base.\n\nOur team will contact you soon! You can also reach us directly:\n${contactInfo}`
      : "We couldn't find an exact answer for that in our knowledge base. Our team will contact you soon!";

    const interaction = await prisma.chatInteraction.create({
      data: {
        sessionId: session.id,
        companyId: session.companyId,
        customerId: session.customerId,
        faqId: null,
        questionText: cleanMessage,
        answersSnapshot: [fallbackMessage],
      },
    });

    return NextResponse.json({
      matched: false,
      interactionId: interaction.id,
      answers: [fallbackMessage],
      answerOptions: [],
      createdAt: interaction.createdAt.toISOString(),
    });
  } catch (err) {
    console.error("Error answering typed question:", err);
    return NextResponse.json(
      { error: "Failed to process your question." },
      { status: 500 }
    );
  }
}

