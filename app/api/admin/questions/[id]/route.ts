import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { questionSchema } from "@/lib/validators";
import { Role } from "@prisma/client";

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const faqId = params.id;

    const existing = await prisma.faq.findUnique({ where: { id: faqId } });
    if (!existing) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }

    if (role !== Role.SUPER_ADMIN && existing.companyId !== companyId) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    const body = await req.json();

    // Quick toggle support
    if (typeof body.isActive === "boolean" && Object.keys(body).length === 1) {
      const updated = await prisma.faq.update({
        where: { id: faqId },
        data: { isActive: body.isActive },
      });
      return NextResponse.json({ success: true, question: updated });
    }

    const parseResult = questionSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { question, category, sortOrder, isActive, answers } = parseResult.data;

    await prisma.faqAnswer.deleteMany({ where: { faqId } });
    const updated = await prisma.faq.update({
      where: { id: faqId },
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
              a.nextFaqId && a.nextFaqId !== faqId ? a.nextFaqId : null,
          })),
        },
      },
      include: { answers: { orderBy: { sortOrder: "asc" } } },
    });

    return NextResponse.json({ success: true, question: updated });
  } catch (err) {
    console.error("Error updating question:", err);
    return NextResponse.json(
      { error: "Failed to update question." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const faqId = params.id;

    const existing = await prisma.faq.findUnique({ where: { id: faqId } });
    if (!existing) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }

    if (role !== Role.SUPER_ADMIN && existing.companyId !== companyId) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    await prisma.faq.delete({ where: { id: faqId } });

    return NextResponse.json({ success: true, message: "Question deleted." });
  } catch (err) {
    console.error("Error deleting question:", err);
    return NextResponse.json(
      { error: "Failed to delete question." },
      { status: 500 }
    );
  }
}

