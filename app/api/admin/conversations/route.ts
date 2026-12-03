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
    const status = searchParams.get("status") || "";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "10", 10));
    const skip = (page - 1) * limit;

    if (search) {
      whereClause.customer = {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { mobile: { contains: search, mode: "insensitive" } },
        ],
      };
    }

    if (status === "ACTIVE" || status === "ENDED") {
      whereClause.status = status;
    }

    if (startDate || endDate) {
      whereClause.startedAt = {};
      if (startDate) whereClause.startedAt.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        whereClause.startedAt.lte = end;
      }
    }

    const [total, sessions] = await Promise.all([
      prisma.chatSession.count({ where: whereClause }),
      prisma.chatSession.findMany({
        where: whereClause,
        include: {
          customer: {
            select: { id: true, name: true, email: true, mobile: true },
          },
          _count: {
            select: { interactions: true },
          },
        },
        orderBy: { startedAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      data: sessions.map((s) => ({
        id: s.id,
        customerId: s.customer.id,
        customerName: s.customer.name,
        customerEmail: s.customer.email,
        customerMobile: s.customer.mobile,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt ? s.endedAt.toISOString() : null,
        status: s.status,
        pageUrl: s.pageUrl,
        questionCount: s._count.interactions,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    console.error("Error fetching conversations:", err);
    return NextResponse.json(
      { error: "Failed to fetch conversations." },
      { status: 500 }
    );
  }
}

