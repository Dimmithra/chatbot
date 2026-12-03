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

    const search = searchParams.get("search")?.trim() || "";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (search) {
      whereClause.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { mobile: { contains: search, mode: "insensitive" } },
      ];
    }

    if (startDate || endDate) {
      whereClause.lastSeenAt = {};
      if (startDate) whereClause.lastSeenAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        whereClause.lastSeenAt.lte = end;
      }
    }

    const customers = await prisma.customer.findMany({
      where: whereClause,
      include: {
        _count: { select: { interactions: true } },
      },
      orderBy: { lastSeenAt: "desc" },
    });

    const csv = buildCsv(
      [
        "Name",
        "Email",
        "Mobile",
        "First Chat",
        "Last Chat",
        "Total Chats",
        "Total Questions Asked",
      ],
      customers.map((c) => [
        c.name,
        c.email || "",
        c.mobile || "",
        c.firstSeenAt.toISOString(),
        c.lastSeenAt.toISOString(),
        c.totalChats,
        c._count.interactions,
      ])
    );

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="customers-${new Date().toISOString().split("T")[0]}.csv"`,
      },
    });
  } catch (err) {
    console.error("Customers CSV export error:", err);
    return NextResponse.json(
      { error: "Failed to export customers CSV." },
      { status: 500 }
    );
  }
}

