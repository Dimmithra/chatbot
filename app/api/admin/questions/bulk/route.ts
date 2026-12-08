import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { questionSchema } from "@/lib/validators";
import { Role } from "@prisma/client";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const body = await req.json();
    const rows = Array.isArray(body?.questions) ? body.questions : null;
    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { error: "Please provide at least one question to import." },
        { status: 400 }
      );
    }

    let targetCompanyId = companyId;
    if (role === Role.SUPER_ADMIN && body.companyId) {
      targetCompanyId = body.companyId;
    }
    if (!targetCompanyId) {
      return NextResponse.json(
        { error: "Company context required." },
        { status: 400 }
      );
    }

    const maxOrder = await prisma.faq.aggregate({
      where: { companyId: targetCompanyId },
      _max: { sortOrder: true },
    });
    let nextOrder = (maxOrder._max.sortOrder ?? 0) + 1;

    let createdCount = 0;
    let linkedCount = 0;
    const errors: Array<{ row: number; error: string }> = [];
    const normalizeKey = (text: string) =>
      text.trim().toLowerCase().replace(/\s+/g, " ");
    const normalizeLooseKey = (text: string) =>
      normalizeKey(text).replace(/[?.!]+$/, "");

    const createdByQuestion = new Map<string, string>();
    const createdByLooseQuestion = new Map<string, string>();
    const pendingLinks: Array<{
      faqId: string;
      answerSortOrder: number;
      nextQuestion: string;
    }> = [];

    for (let i = 0; i < rows.length; i++) {
      const parsed = questionSchema.safeParse(rows[i]);
      if (!parsed.success) {
        errors.push({
          row: i + 1,
          error: parsed.error.errors[0]?.message || "Invalid question row",
        });
        continue;
      }

      const { question, category, isActive, answers } = parsed.data;
      const created = await prisma.faq.create({
        data: {
          companyId: targetCompanyId,
          question,
          category,
          sortOrder: nextOrder++,
          isActive,
          answers: {
            create: answers.map((a, idx) => ({
              answer: a.answer.trim(),
              sortOrder: idx + 1,
              nextFaqId: a.nextFaqId || null,
            })),
          },
        },
      });
      createdByQuestion.set(normalizeKey(question), created.id);
      createdByLooseQuestion.set(normalizeLooseKey(question), created.id);
      answers.forEach((a, idx) => {
        if (!a.nextFaqId && a.nextQuestion?.trim()) {
          pendingLinks.push({
            faqId: created.id,
            answerSortOrder: idx + 1,
            nextQuestion: a.nextQuestion,
          });
        }
      });
      createdCount++;
    }

    if (pendingLinks.length > 0) {
      const allFaqs = await prisma.faq.findMany({
        where: { companyId: targetCompanyId },
        select: { id: true, question: true },
      });
      for (const f of allFaqs) {
        createdByQuestion.set(normalizeKey(f.question), f.id);
        createdByLooseQuestion.set(normalizeLooseKey(f.question), f.id);
      }
      await Promise.all(
        pendingLinks.map(async (link) => {
          const targetId =
            createdByQuestion.get(normalizeKey(link.nextQuestion)) ||
            createdByLooseQuestion.get(normalizeLooseKey(link.nextQuestion));
          if (targetId && targetId !== link.faqId) {
            await prisma.faqAnswer.updateMany({
              where: { faqId: link.faqId, sortOrder: link.answerSortOrder },
              data: { nextFaqId: targetId },
            });
            linkedCount++;
          }
        })
      );
    }

    if (createdCount === 0) {
      return NextResponse.json(
        {
          error:
            errors[0]?.error ||
            "No valid questions found. Each question requires at least 2 answers.",
          errors,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      createdCount,
      linkedCount,
      skippedCount: errors.length,
      errors,
    });
  } catch (err) {
    console.error("Error bulk importing questions:", err);
    return NextResponse.json(
      { error: "Failed to import questions." },
      { status: 500 }
    );
  }
}

