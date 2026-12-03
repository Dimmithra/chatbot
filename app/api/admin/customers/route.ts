import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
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
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "10", 10));
    const skip = (page - 1) * limit;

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

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where: whereClause }),
      prisma.customer.findMany({
        where: whereClause,
        include: {
          _count: {
            select: { interactions: true },
          },
        },
        orderBy: { lastSeenAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      data: customers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        mobile: c.mobile,
        firstSeenAt: c.firstSeenAt.toISOString(),
        lastSeenAt: c.lastSeenAt.toISOString(),
        totalChats: c.totalChats,
        questionsAsked: c._count.interactions,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    console.error("Error fetching customers:", err);
    return NextResponse.json(
      { error: "Failed to fetch customers." },
      { status: 500 }
    );
  }
}

