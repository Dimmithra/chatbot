import type { ServerResponse } from "node:http";
import { Role } from "@prisma/client";
import prisma, { ciContains } from "../db";
import type { AuthUser } from "../auth";
import { buildCsv } from "../csv";
import { sendCsv, sendJson } from "../http";

function getTargetCompanyId(user: AuthUser, url: URL): string | null {
  if (user.role === Role.SUPER_ADMIN && url.searchParams.get("companyId")) {
    return url.searchParams.get("companyId");
  }
  return user.companyId;
}

export async function handleCustomers(
  user: AuthUser,
  url: URL,
  idParam: string | null,
  isExport: boolean,
  res: ServerResponse
) {
  if (idParam) {
    const customer = await prisma.customer.findUnique({
      where: { id: idParam },
      include: {
        chatSessions: {
          orderBy: { startedAt: "desc" },
          include: { interactions: { orderBy: { createdAt: "asc" } } },
        },
      },
    });

    if (!customer) {
      return sendJson(res, 404, { error: "Customer not found." });
    }
    if (
      user.role !== Role.SUPER_ADMIN &&
      customer.companyId !== user.companyId
    ) {
      return sendJson(res, 403, { error: "Access denied." });
    }

    return sendJson(res, 200, {
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        mobile: customer.mobile,
        firstSeenAt: customer.firstSeenAt.toISOString(),
        lastSeenAt: customer.lastSeenAt.toISOString(),
        totalChats: customer.totalChats,
      },
      sessions: customer.chatSessions.map((s) => ({
        id: s.id,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt ? s.endedAt.toISOString() : null,
        pageUrl: s.pageUrl,
        status: s.status,
        interactions: s.interactions.map((item) => ({
          id: item.id,
          questionText: item.questionText,
          answers: Array.isArray(item.answersSnapshot)
            ? (item.answersSnapshot as string[])
            : [],
          helpful: item.helpful,
          createdAt: item.createdAt.toISOString(),
        })),
      })),
    });
  }

  const targetCompanyId = getTargetCompanyId(user, url);
  const whereClause: any = targetCompanyId ? { companyId: targetCompanyId } : {};

  const search = url.searchParams.get("search")?.trim() || "";
  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");

  if (search) {
    whereClause.OR = [
      { name: ciContains(search) },
      { email: ciContains(search) },
      { mobile: ciContains(search) },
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

  if (isExport) {
    const customers = await prisma.customer.findMany({
      where: whereClause,
      include: { _count: { select: { interactions: true } } },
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

    return sendCsv(
      res,
      `customers-${new Date().toISOString().split("T")[0]}.csv`,
      csv
    );
  }

  const page = Math.max(
    1,
    parseInt(url.searchParams.get("page") || "1", 10)
  );
  const limit = Math.max(
    1,
    parseInt(url.searchParams.get("limit") || "10", 10)
  );
  const skip = (page - 1) * limit;

  const [total, customers] = await Promise.all([
    prisma.customer.count({ where: whereClause }),
    prisma.customer.findMany({
      where: whereClause,
      include: { _count: { select: { interactions: true } } },
      orderBy: { lastSeenAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  return sendJson(res, 200, {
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
}

export async function handleConversations(
  user: AuthUser,
  url: URL,
  idParam: string | null,
  res: ServerResponse
) {
  if (idParam) {
    const chatSession = await prisma.chatSession.findUnique({
      where: { id: idParam },
      include: {
        customer: true,
        interactions: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!chatSession) {
      return sendJson(res, 404, { error: "Conversation not found." });
    }
    if (
      user.role !== Role.SUPER_ADMIN &&
      chatSession.companyId !== user.companyId
    ) {
      return sendJson(res, 403, { error: "Access denied." });
    }

    return sendJson(res, 200, {
      session: {
        id: chatSession.id,
        startedAt: chatSession.startedAt.toISOString(),
        endedAt: chatSession.endedAt ? chatSession.endedAt.toISOString() : null,
        status: chatSession.status,
        pageUrl: chatSession.pageUrl,
        ipAddress: chatSession.ipAddress,
        userAgent: chatSession.userAgent,
      },
      customer: {
        id: chatSession.customer.id,
        name: chatSession.customer.name,
        email: chatSession.customer.email,
        mobile: chatSession.customer.mobile,
      },
      interactions: chatSession.interactions.map((item) => ({
        id: item.id,
        questionText: item.questionText,
        answers: Array.isArray(item.answersSnapshot)
          ? (item.answersSnapshot as string[])
          : [],
        helpful: item.helpful,
        createdAt: item.createdAt.toISOString(),
      })),
    });
  }

  const targetCompanyId = getTargetCompanyId(user, url);
  const whereClause: any = targetCompanyId ? { companyId: targetCompanyId } : {};

  const search = url.searchParams.get("search")?.trim() || "";
  const status = url.searchParams.get("status") || "";
  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");
  const page = Math.max(
    1,
    parseInt(url.searchParams.get("page") || "1", 10)
  );
  const limit = Math.max(
    1,
    parseInt(url.searchParams.get("limit") || "10", 10)
  );
  const skip = (page - 1) * limit;

  if (search) {
    whereClause.customer = {
      OR: [
        { name: ciContains(search) },
        { email: ciContains(search) },
        { mobile: ciContains(search) },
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
        _count: { select: { interactions: true } },
      },
      orderBy: { startedAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  return sendJson(res, 200, {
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
}

export async function handleQaLog(
  user: AuthUser,
  url: URL,
  isExport: boolean,
  res: ServerResponse
) {
  const targetCompanyId = getTargetCompanyId(user, url);
  const whereClause: any = targetCompanyId ? { companyId: targetCompanyId } : {};

  const customerSearch = url.searchParams.get("customer")?.trim() || "";
  const questionSearch = url.searchParams.get("question")?.trim() || "";
  const helpfulFilter = url.searchParams.get("helpful") || "all";
  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");

  if (customerSearch) {
    whereClause.customer = {
      OR: [
        { name: ciContains(customerSearch) },
        { email: ciContains(customerSearch) },
        { mobile: ciContains(customerSearch) },
      ],
    };
  }

  if (questionSearch) {
    whereClause.questionText = ciContains(questionSearch);
  }

  if (helpfulFilter === "yes") whereClause.helpful = true;
  else if (helpfulFilter === "no") whereClause.helpful = false;
  else if (helpfulFilter === "none") whereClause.helpful = null;

  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      whereClause.createdAt.lte = end;
    }
  }

  if (isExport) {
    const interactions = await prisma.chatInteraction.findMany({
      where: whereClause,
      include: {
        customer: { select: { name: true, email: true, mobile: true } },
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
        item.helpful === true
          ? "Yes"
          : item.helpful === false
          ? "No"
          : "Unrated",
      ])
    );

    return sendCsv(
      res,
      `qa-log-${new Date().toISOString().split("T")[0]}.csv`,
      csv
    );
  }

  const page = Math.max(
    1,
    parseInt(url.searchParams.get("page") || "1", 10)
  );
  const limit = Math.max(
    1,
    parseInt(url.searchParams.get("limit") || "15", 10)
  );
  const skip = (page - 1) * limit;

  const [total, interactions] = await Promise.all([
    prisma.chatInteraction.count({ where: whereClause }),
    prisma.chatInteraction.findMany({
      where: whereClause,
      include: {
        customer: { select: { id: true, name: true, email: true, mobile: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  return sendJson(res, 200, {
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
}

