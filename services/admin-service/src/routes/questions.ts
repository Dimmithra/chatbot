import type { IncomingMessage, ServerResponse } from "node:http";
import { Role } from "@prisma/client";
import { z } from "zod";
import prisma, { ciContains } from "../db";
import type { AuthUser } from "../auth";
import { readJsonBody, sendJson } from "../http";

const questionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Question must be at least 3 characters")
    .max(500, "Question cannot exceed 500 characters"),
  category: z
    .string()
    .trim()
    .min(1, "Category is required")
    .max(100)
    .default("General"),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  answers: z
    .array(
      z.object({
        answer: z
          .string()
          .trim()
          .min(1, "Answer text cannot be empty")
          .max(5000, "Answer is too long"),
        nextFaqId: z.string().optional().nullable(),
        nextQuestion: z.string().optional().nullable(),
      })
    )
    .min(2, "Every question must have at least 2 predefined answers"),
});

const reorderQuestionsSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export async function handleQuestions(
  method: string,
  user: AuthUser,
  url: URL,
  idParam: string | null,
  action: "list" | "reorder" | "bulk",
  req: IncomingMessage,
  res: ServerResponse
) {
  if (action === "bulk" && method === "POST") {
    const body = await readJsonBody(req);
    const rows = Array.isArray(body?.questions) ? body.questions : null;
    if (!rows || rows.length === 0) {
      return sendJson(res, 400, {
        error: "Please provide at least one question to import.",
      });
    }

    let targetCompanyId = user.companyId;
    if (user.role === Role.SUPER_ADMIN && body.companyId) {
      targetCompanyId = body.companyId;
    }
    if (!targetCompanyId) {
      return sendJson(res, 400, { error: "Company context required." });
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
    const pendingLinks: Array<{ faqId: string; answerSortOrder: number; nextQuestion: string }> = [];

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
      return sendJson(res, 400, {
        error:
          errors[0]?.error ||
          "No valid questions found. Each question requires at least 2 answers.",
        errors,
      });
    }

    return sendJson(res, 200, {
      success: true,
      createdCount,
      linkedCount,
      skippedCount: errors.length,
      errors,
    });
  }

  if (action === "reorder" && method === "POST") {
    const body = await readJsonBody(req);
    const parseResult = reorderQuestionsSchema.safeParse(body);
    if (!parseResult.success) {
      return sendJson(res, 400, { error: "Invalid reorder payload." });
    }

    await Promise.all(
      parseResult.data.orderedIds.map((id, idx) =>
        prisma.faq.updateMany({
          where:
            user.role === Role.SUPER_ADMIN
              ? { id }
              : { id, companyId: user.companyId || undefined },
          data: { sortOrder: idx + 1 },
        })
      )
    );

    return sendJson(res, 200, { success: true });
  }

  if (!idParam) {
    if (method === "GET") {
      let targetCompanyId = user.companyId;
      if (user.role === Role.SUPER_ADMIN && url.searchParams.get("companyId")) {
        targetCompanyId = url.searchParams.get("companyId");
      }
      if (!targetCompanyId) {
        return sendJson(res, 400, { error: "Company context required." });
      }

      const search = url.searchParams.get("search")?.trim() || "";
      const category = url.searchParams.get("category") || "";

      const whereClause: any = { companyId: targetCompanyId };
      if (category) whereClause.category = category;
      if (search) {
        whereClause.OR = [
          { question: ciContains(search) },
          {
            answers: {
              some: { answer: ciContains(search) },
            },
          },
        ];
      }

      const [faqs, categoriesRaw] = await Promise.all([
        prisma.faq.findMany({
          where: whereClause,
          include: {
            answers: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
          },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        }),
        prisma.faq.findMany({
          where: { companyId: targetCompanyId },
          select: { category: true },
          distinct: ["category"],
        }),
      ]);

      return sendJson(res, 200, {
        data: faqs.map((f) => ({
          id: f.id,
          question: f.question,
          category: f.category,
          sortOrder: f.sortOrder,
          isActive: f.isActive,
          createdAt: f.createdAt.toISOString(),
          updatedAt: f.updatedAt.toISOString(),
          answers: f.answers.map((a) => ({
            id: a.id,
            answer: a.answer,
            sortOrder: a.sortOrder,
            nextFaqId: a.nextFaqId ?? null,
          })),
        })),
        categories: categoriesRaw.map((c) => c.category),
      });
    }

    if (method === "POST") {
      const body = await readJsonBody(req);
      const parseResult = questionSchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, {
          error: parseResult.error.errors[0]?.message || "Invalid input",
        });
      }

      let targetCompanyId = user.companyId;
      if (user.role === Role.SUPER_ADMIN && body.companyId) {
        targetCompanyId = body.companyId;
      }
      if (!targetCompanyId) {
        return sendJson(res, 400, { error: "Company context required." });
      }

      const { question, category, sortOrder, isActive, answers } =
        parseResult.data;

      const maxOrder = await prisma.faq.aggregate({
        where: { companyId: targetCompanyId },
        _max: { sortOrder: true },
      });

      const nextOrder =
        sortOrder > 0 ? sortOrder : (maxOrder._max.sortOrder ?? 0) + 1;

      const created = await prisma.faq.create({
        data: {
          companyId: targetCompanyId,
          question,
          category,
          sortOrder: nextOrder,
          isActive,
          answers: {
            create: answers.map((a, idx) => ({
              answer: a.answer.trim(),
              sortOrder: idx + 1,
              nextFaqId: a.nextFaqId || null,
            })),
          },
        },
        include: { answers: { orderBy: { sortOrder: "asc" } } },
      });

      return sendJson(res, 200, { success: true, question: created });
    }
  } else {
    const existing = await prisma.faq.findUnique({ where: { id: idParam } });
    if (!existing) {
      return sendJson(res, 404, { error: "Question not found." });
    }
    if (
      user.role !== Role.SUPER_ADMIN &&
      existing.companyId !== user.companyId
    ) {
      return sendJson(res, 403, { error: "Access denied." });
    }

    if (method === "PUT") {
      const body = await readJsonBody(req);
      if (
        typeof body.isActive === "boolean" &&
        Object.keys(body).length === 1
      ) {
        const updated = await prisma.faq.update({
          where: { id: idParam },
          data: { isActive: body.isActive },
        });
        return sendJson(res, 200, { success: true, question: updated });
      }

      const parseResult = questionSchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, {
          error: parseResult.error.errors[0]?.message || "Invalid input",
        });
      }

      const { question, category, sortOrder, isActive, answers } =
        parseResult.data;

      await prisma.faqAnswer.deleteMany({ where: { faqId: idParam } });
      const updated = await prisma.faq.update({
        where: { id: idParam },
        data: {
          question,
          category,
          sortOrder: sortOrder ?? existing.sortOrder,
          isActive,
          answers: {
            create: answers.map((a, idx) => ({
              answer: a.answer.trim(),
              sortOrder: idx + 1,
              nextFaqId:
                a.nextFaqId && a.nextFaqId !== idParam ? a.nextFaqId : null,
            })),
          },
        },
        include: { answers: { orderBy: { sortOrder: "asc" } } },
      });

      return sendJson(res, 200, { success: true, question: updated });
    }

    if (method === "DELETE") {
      await prisma.faq.delete({ where: { id: idParam } });
      return sendJson(res, 200, {
        success: true,
        message: "Question deleted.",
      });
    }
  }

  return sendJson(res, 405, { error: "Method Not Allowed" });
}

