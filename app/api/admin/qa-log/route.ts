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

    const customerSearch = searchParams.get("customer")?.trim() || "";
    const questionSearch = searchParams.get("question")?.trim() || "";
    const helpfulFilter = searchParams.get("helpful") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, parseInt(searchParams.get("limit") || "15", 10));
    const skip = (page - 1) * limit;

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

    const [total, interactions] = await Promise.all([
      prisma.chatInteraction.count({ where: whereClause }),
      prisma.chatInteraction.findMany({
        where: whereClause,
        include: {
          customer: {
            select: { id: true, name: true, email: true, mobile: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      data: interactions.map((item) => ({
        id: item.id,
        sessionId: item.sessionId,
        customerId: item.customer.id,
        customerName: item.customer.name,
        customerEmail: item.customer.email,
        customerMobile: item.customer.mobile,
        questionText: item.questionText,
        answers: Array.isArray(item.answersSnapshot)
          ? (item.answersSnapshot as string[])
          : [],
        helpful: item.helpful,
        createdAt: item.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    console.error("Error fetching Q&A log:", err);
    return NextResponse.json(
      { error: "Failed to fetch Q&A log." },
      { status: 500 }
    );
  }
}

