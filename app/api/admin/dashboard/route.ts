import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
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

    const companyWhere = targetCompanyId ? { companyId: targetCompanyId } : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalCustomers,
      totalChats,
      totalQuestionsAsked,
      helpfulYesCount,
      helpfulTotalCount,
      newCustomersToday,
      recentCustomers,
    ] = await Promise.all([
      prisma.customer.count({ where: companyWhere }),
      prisma.chatSession.count({ where: companyWhere }),
      prisma.chatInteraction.count({ where: companyWhere }),
      prisma.chatInteraction.count({ where: { ...companyWhere, helpful: true } }),
      prisma.chatInteraction.count({
        where: { ...companyWhere, helpful: { not: null } },
      }),
      prisma.customer.count({
        where: { ...companyWhere, firstSeenAt: { gte: startOfToday } },
      }),
      prisma.customer.findMany({
        where: companyWhere,
        orderBy: { lastSeenAt: "desc" },
        take: 5,
        include: {
          _count: { select: { interactions: true } },
        },
      }),
    ]);

    const helpfulPercentage =
      helpfulTotalCount > 0
        ? Math.round((helpfulYesCount / helpfulTotalCount) * 100)
        : 0;

    // Top 5 most selected questions
    const topInteractions = await prisma.chatInteraction.groupBy({
      by: ["questionText"],
      where: companyWhere,
      _count: { questionText: true },
      orderBy: { _count: { questionText: "desc" } },
      take: 5,
    });

    const topQuestions = topInteractions.map((item) => ({
      question: item.questionText,
      askCount: item._count.questionText,
    }));

    // Chats per day (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const recentSessions = await prisma.chatSession.findMany({
      where: {
        ...companyWhere,
        startedAt: { gte: thirtyDaysAgo },
      },
      select: { startedAt: true },
      orderBy: { startedAt: "asc" },
    });

    const chartMap: Record<string, number> = {};
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      chartMap[d.toISOString().split("T")[0]] = 0;
    }

    for (const s of recentSessions) {
      const key = s.startedAt.toISOString().split("T")[0];
      if (chartMap[key] !== undefined) {
        chartMap[key] += 1;
      }
    }

    const chatsPerDay = Object.entries(chartMap).map(([date, count]) => ({
      date,
      count,
    }));

    return NextResponse.json({
      metrics: {
        totalCustomers,
        totalChats,
        totalQuestionsAsked,
        helpfulPercentage,
        helpfulTotalCount,
        newCustomersToday,
      },
      topQuestions,
      chatsPerDay,
      recentCustomers: recentCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        mobile: c.mobile,
        totalChats: c.totalChats,
        questionsAsked: c._count.interactions,
        lastSeenAt: c.lastSeenAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("Dashboard metrics error:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard metrics" },
      { status: 500 }
    );
  }
}
