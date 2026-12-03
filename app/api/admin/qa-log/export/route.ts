import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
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

    const whereClause: any = targetCompanyId ? { companyId: targetCompanyId } : {};

    const customerSearch = searchParams.get("customer")?.trim() || "";
    const questionSearch = searchParams.get("question")?.trim() || "";
    const helpfulFilter = searchParams.get("helpful") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (customerSearch) {
      whereClause.customer = {
        OR: [
          { name: { contains: customerSearch, mode: "insensitive" } },
          { email: { contains: customerSearch, mode: "insensitive" } },
          { mobile: { contains: customerSearch, mode: "insensitive" } },
        ],
      };
    }

    if (questionSearch) {
      whereClause.questionText = { contains: questionSearch, mode: "insensitive" };
    }

    if (helpfulFilter === "yes") {
      whereClause.helpful = true;
    } else if (helpfulFilter === "no") {
      whereClause.helpful = false;
    } else if (helpfulFilter === "none") {
      whereClause.helpful = null;
    }

    if (startDate || endDate) {
      whereClause.createdAt = {};
      if (startDate) whereClause.createdAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        whereClause.createdAt.lte = end;
      }
    }

    const interactions = await prisma.chatInteraction.findMany({
      where: whereClause,
      include: {
        customer: {
          select: { name: true, email: true, mobile: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const csv = buildCsv(
      [
        "Date",
        "Customer Name",
        "Customer Email",
        "Customer Mobile",
        "Question Selected",
        "Answers Shown",
        "Helpful",
      ],
      interactions.map((item) => [
        item.createdAt.toISOString(),
        item.customer.name,
        item.customer.email || "",
        item.customer.mobile || "",
        item.questionText,
        Array.isArray(item.answersSnapshot)
          ? (item.answersSnapshot as string[]).join(" | ")
          : "",
        item.helpful === true ? "Yes" : item.helpful === false ? "No" : "Unrated",
      ])
    );

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="qa-log-${new Date().toISOString().split("T")[0]}.csv"`,
      },
    });
  } catch (err) {
    console.error("Q&A log CSV export error:", err);
    return NextResponse.json(
      { error: "Failed to export Q&A log." },
      { status: 500 }
    );
  }
}

