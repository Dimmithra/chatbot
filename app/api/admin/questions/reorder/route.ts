import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerAuthSession } from "@/lib/auth";
import { reorderQuestionsSchema } from "@/lib/validators";
import { Role } from "@prisma/client";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const body = await req.json();

    const parseResult = reorderQuestionsSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Invalid reorder payload." },
        { status: 400 }
      );
    }

    const { orderedIds } = parseResult.data;

    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.faq.updateMany({
          where:
            role === Role.SUPER_ADMIN
              ? { id }
              : { id, companyId: companyId },
          data: { sortOrder: idx + 1 },
        })
      )
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Error reordering questions:", err);
    return NextResponse.json(
      { error: "Failed to reorder questions." },
      { status: 500 }
    );
  }
}

