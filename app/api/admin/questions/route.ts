import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { questionSchema } from "@/lib/validators";
import { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const { searchParams } = new URL(req.url);

    let targetCompanyId = companyId;
    if (role === Role.SUPER_ADMIN && searchParams.get("companyId")) {
      targetCompanyId = searchParams.get("companyId");
    }

    if (!targetCompanyId) {
      return NextResponse.json(
        { error: "Company context required." },
        { status: 400 }
      );
    }

    const search = searchParams.get("search")?.trim() || "";
    const category = searchParams.get("category") || "";

    const whereClause: any = { companyId: targetCompanyId };
    if (category) whereClause.category = category;
    if (search) {
      whereClause.OR = [
        { question: { contains: search, mode: "insensitive" } },
        { answers: { some: { answer: { contains: search, mode: "insensitive" } } } },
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

    return NextResponse.json({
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
  } catch (err) {
    console.error("Error fetching questions:", err);
    return NextResponse.json(
      { error: "Failed to fetch questions." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const body = await req.json();

    const parseResult = questionSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid input" },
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

    const { question, category, sortOrder, isActive, answers } = parseResult.data;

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

    return NextResponse.json({ success: true, question: created });
  } catch (err) {
    console.error("Error creating question:", err);
    return NextResponse.json(
      { error: "Failed to create question." },
      { status: 500 }
    );
  }
}

