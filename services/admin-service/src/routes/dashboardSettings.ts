import type { IncomingMessage, ServerResponse } from "node:http";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { Role } from "@prisma/client";
import { z } from "zod";
import prisma from "../db";
import type { AuthUser } from "../auth";
import { readJsonBody, sendJson } from "../http";
import { sendCompanyChatReport } from "../reportScheduler";

const companySettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(100),
  logoUrl: z
    .string()
    .refine(
      (val) => {
        if (!val) return true;
        if (val.startsWith("data:image/")) {
          return val.length <= 2_000_000;
        }
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Must be a valid image upload (Base64) or http(s) URL" }
    )
    .or(z.literal(""))
    .optional()
    .nullable(),
  themeColor: z
    .string()
    .regex(
      /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/,
      "Theme color must be a valid hex code (e.g. #2563EB)"
    ),
  welcomeMessage: z.string().trim().min(5, "Welcome message is required"),
  contactInfo: z.string().trim().max(500).optional().nullable(),
  allowedDomains: z
    .array(z.string().trim())
    .min(1, "At least one allowed domain must be specified"),
  dailyEmailEnabled: z.boolean().optional().default(false),
  reportEmail: z
    .string()
    .trim()
    .email("Report email must be a valid email address")
    .or(z.literal(""))
    .optional()
    .nullable(),
  dailyWhatsappEnabled: z.boolean().optional().default(false),
  reportWhatsapp: z
    .string()
    .trim()
    .regex(
      /^\+?\d{9,15}$/,
      "WhatsApp number must be 9-15 digits (optional leading +)"
    )
    .or(z.literal(""))
    .optional()
    .nullable(),
  reportIntervalHours: z.coerce
    .number()
    .int()
    .min(1, "Interval must be between 1 and 24 hours")
    .max(24, "Interval must be between 1 and 24 hours")
    .optional()
    .default(24),
});

const createCompanySchema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters"),
  allowedDomains: z.array(z.string().trim()).default(["localhost"]),
  themeColor: z.string().default("#2563EB"),
  welcomeMessage: z
    .string()
    .default(
      "Welcome to our support chat! Fill in your details below to start."
    ),
  contactInfo: z.string().optional().nullable(),
  adminName: z.string().trim().min(2, "Admin name is required"),
  adminEmail: z.string().email("Valid admin email is required"),
  adminPassword: z.string().min(8, "Password must be at least 8 characters"),
});

export async function handleDashboard(
  user: AuthUser,
  url: URL,
  res: ServerResponse
) {
  let targetCompanyId = user.companyId;
  if (user.role === Role.SUPER_ADMIN && url.searchParams.get("companyId")) {
    targetCompanyId = url.searchParams.get("companyId");
  }

  const companyWhere = targetCompanyId ? { companyId: targetCompanyId } : {};
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  thirtyDaysAgo.setHours(0, 0, 0, 0);

  const [
    totalCustomers,
    totalChats,
    totalQuestionsAsked,
    helpfulYesCount,
    helpfulTotalCount,
    newCustomersToday,
    recentCustomers,
    topInteractions,
    recentSessions,
  ] = await Promise.all([
    prisma.customer.count({ where: companyWhere }),
    prisma.chatSession.count({ where: companyWhere }),
    prisma.chatInteraction.count({ where: companyWhere }),
    prisma.chatInteraction.count({
      where: { ...companyWhere, helpful: true },
    }),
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
      include: { _count: { select: { interactions: true } } },
    }),
    prisma.chatInteraction.groupBy({
      by: ["questionText"],
      where: companyWhere,
      _count: { questionText: true },
      orderBy: { _count: { questionText: "desc" } },
      take: 5,
    }),
    prisma.chatSession.findMany({
      where: { ...companyWhere, startedAt: { gte: thirtyDaysAgo } },
      select: { startedAt: true },
      orderBy: { startedAt: "asc" },
    }),
  ]);

  const helpfulPercentage =
    helpfulTotalCount > 0
      ? Math.round((helpfulYesCount / helpfulTotalCount) * 100)
      : 0;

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

  return sendJson(res, 200, {
    metrics: {
      totalCustomers,
      totalChats,
      totalQuestionsAsked,
      helpfulPercentage,
      helpfulTotalCount,
      newCustomersToday,
    },
    topQuestions: topInteractions.map((item) => ({
      question: item.questionText,
      askCount: item._count.questionText,
    })),
    chatsPerDay: Object.entries(chartMap).map(([date, count]) => ({
      date,
      count,
    })),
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
}

export async function handleSettings(
  method: string,
  user: AuthUser,
  url: URL,
  req: IncomingMessage,
  res: ServerResponse
) {
  if (method === "GET") {
    let targetCompanyId = user.companyId;
    if (user.role === Role.SUPER_ADMIN && url.searchParams.get("companyId")) {
      targetCompanyId = url.searchParams.get("companyId");
    }
    if (!targetCompanyId) {
      return sendJson(res, 400, { error: "Company context required." });
    }

    const company = await prisma.company.findUnique({
      where: { id: targetCompanyId },
    });
    if (!company) {
      return sendJson(res, 404, { error: "Company not found." });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const embedScript = `<script src="${appUrl}/widget.js" data-company-key="${company.publicKey}" async></script>`;
    const iframeCode = `<iframe src="${appUrl}/widget/${company.publicKey}" style="width: 380px; height: 600px; border: none; border-radius: 16px; box-shadow: 0 4px 14px rgba(0,0,0,0.15);" allow="clipboard-write"></iframe>`;

    let allowedDomainsList: string[] = [];
    if (Array.isArray(company.allowedDomains)) {
      allowedDomainsList = company.allowedDomains as string[];
    } else if (typeof company.allowedDomains === "string") {
      try {
        allowedDomainsList = JSON.parse(company.allowedDomains);
      } catch {
        allowedDomainsList = [company.allowedDomains];
      }
    }

    return sendJson(res, 200, {
      company: {
        id: company.id,
        name: company.name,
        publicKey: company.publicKey,
        allowedDomains: allowedDomainsList,
        themeColor: company.themeColor,
        logoUrl: company.logoUrl,
        welcomeMessage: company.welcomeMessage,
        contactInfo: company.contactInfo,
        isActive: company.isActive,
        dailyEmailEnabled: company.dailyEmailEnabled,
        reportEmail: company.reportEmail || "",
        dailyWhatsappEnabled: company.dailyWhatsappEnabled,
        reportWhatsapp: company.reportWhatsapp || "",
        reportIntervalHours: company.reportIntervalHours || 24,
        lastReportSentAt: company.lastReportSentAt
          ? company.lastReportSentAt.toISOString()
          : null,
      },
      embedScript,
      iframeCode,
    });
  }

  if (method === "PUT") {
    const body = await readJsonBody(req);
    const parseResult = companySettingsSchema.safeParse(body);
    if (!parseResult.success) {
      return sendJson(res, 400, {
        error:
          parseResult.error.errors[0]?.message || "Invalid settings input.",
      });
    }

    let targetCompanyId = user.companyId;
    if (user.role === Role.SUPER_ADMIN && body.companyId) {
      targetCompanyId = body.companyId;
    }
    if (!targetCompanyId) {
      return sendJson(res, 400, { error: "Company context required." });
    }

    const {
      name,
      logoUrl,
      themeColor,
      welcomeMessage,
      contactInfo,
      allowedDomains,
      dailyEmailEnabled,
      reportEmail,
      dailyWhatsappEnabled,
      reportWhatsapp,
      reportIntervalHours,
    } = parseResult.data;

    if (dailyEmailEnabled && !reportEmail?.trim()) {
      return sendJson(res, 400, {
        error: "Please enter a target email address when Email Reports are enabled.",
      });
    }

    if (dailyWhatsappEnabled && !reportWhatsapp?.trim()) {
      return sendJson(res, 400, {
        error:
          "Please enter a target WhatsApp number when WhatsApp Reports are enabled.",
      });
    }

    const updated = await prisma.company.update({
      where: { id: targetCompanyId },
      data: {
        name,
        logoUrl: logoUrl || null,
        themeColor,
        welcomeMessage,
        contactInfo: contactInfo || null,
        allowedDomains,
        dailyEmailEnabled: Boolean(dailyEmailEnabled),
        reportEmail: reportEmail?.trim() || null,
        dailyWhatsappEnabled: Boolean(dailyWhatsappEnabled),
        reportWhatsapp: reportWhatsapp?.trim() || null,
        reportIntervalHours: reportIntervalHours ?? 24,
      },
    });

    return sendJson(res, 200, {
      success: true,
      message: "Company settings updated successfully.",
      company: updated,
    });
  }

  return sendJson(res, 405, { error: "Method Not Allowed" });
}

export async function handleSendReport(
  user: AuthUser,
  url: URL,
  req: IncomingMessage,
  res: ServerResponse
) {
  const body = await readJsonBody(req);
  let targetCompanyId = user.companyId;
  if (
    user.role === Role.SUPER_ADMIN &&
    (body.companyId || url.searchParams.get("companyId"))
  ) {
    targetCompanyId = body.companyId || url.searchParams.get("companyId");
  }
  if (!targetCompanyId) {
    return sendJson(res, 400, { error: "Company context required." });
  }

  const company = await prisma.company.findUnique({
    where: { id: targetCompanyId },
    select: {
      dailyEmailEnabled: true,
      reportEmail: true,
      dailyWhatsappEnabled: true,
      reportWhatsapp: true,
    },
  });

  if (!company) {
    return sendJson(res, 404, { error: "Company not found." });
  }

  if (
    !(company.dailyEmailEnabled && company.reportEmail) &&
    !(company.dailyWhatsappEnabled && company.reportWhatsapp)
  ) {
    return sendJson(res, 400, {
      error:
        "Enable Email or WhatsApp reports and save a recipient before sending.",
    });
  }

  const result = await sendCompanyChatReport(targetCompanyId);
  return sendJson(res, 200, {
    success: true,
    result,
  });
}

export async function handleCompanies(
  method: string,
  user: AuthUser,
  companyIdParam: string | null,
  req: IncomingMessage,
  res: ServerResponse
) {
  if (user.role !== Role.SUPER_ADMIN) {
    return sendJson(res, 403, { error: "Access denied. Super Admin only." });
  }

  if (!companyIdParam) {
    if (method === "GET") {
      const companies = await prisma.company.findMany({
        include: {
          users: { select: { id: true, name: true, email: true, role: true } },
          _count: {
            select: { faqs: true, chatSessions: true, customers: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return sendJson(res, 200, {
        companies: companies.map((c) => ({
          id: c.id,
          name: c.name,
          publicKey: c.publicKey,
          allowedDomains: c.allowedDomains,
          themeColor: c.themeColor,
          logoUrl: c.logoUrl,
          welcomeMessage: c.welcomeMessage,
          isActive: c.isActive,
          createdAt: c.createdAt.toISOString(),
          users: c.users,
          stats: {
            faqCount: c._count.faqs,
            sessionCount: c._count.chatSessions,
            customerCount: c._count.customers,
          },
        })),
      });
    }

    if (method === "POST") {
      const body = await readJsonBody(req);
      const parseResult = createCompanySchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, {
          error:
            parseResult.error.errors[0]?.message || "Validation failed.",
        });
      }

      const {
        name,
        allowedDomains,
        themeColor,
        welcomeMessage,
        contactInfo,
        adminName,
        adminEmail,
        adminPassword,
      } = parseResult.data;

      const existingUser = await prisma.user.findUnique({
        where: { email: adminEmail.toLowerCase().trim() },
      });
      if (existingUser) {
        return sendJson(res, 400, {
          error: "A user with this email address already exists.",
        });
      }

      const generatedPublicKey =
        "pk_" + crypto.randomBytes(12).toString("hex");
      const passwordHash = await bcrypt.hash(adminPassword, 10);

      const company = await prisma.company.create({
        data: {
          name,
          publicKey: generatedPublicKey,
          allowedDomains,
          themeColor: themeColor || "#2563EB",
          welcomeMessage,
          contactInfo: contactInfo || null,
          isActive: true,
        },
      });

      try {
        const createdUser = await prisma.user.create({
          data: {
            companyId: company.id,
            name: adminName,
            email: adminEmail.toLowerCase().trim(),
            passwordHash,
            role: Role.COMPANY_ADMIN,
          },
        });

        return sendJson(res, 200, {
          success: true,
          message: `Company '${company.name}' and admin user '${createdUser.email}' created successfully.`,
          company,
        });
      } catch (err) {
        await prisma.company.delete({ where: { id: company.id } }).catch(() => {});
        throw err;
      }
    }
  } else {
    if (method === "PUT") {
      const body = await readJsonBody(req);
      const updated = await prisma.company.update({
        where: { id: companyIdParam },
        data: {
          ...(typeof body.isActive === "boolean" && { isActive: body.isActive }),
          ...(body.name && { name: body.name }),
          ...(body.themeColor && { themeColor: body.themeColor }),
        },
      });
      return sendJson(res, 200, { success: true, company: updated });
    }

    if (method === "DELETE") {
      await prisma.company.delete({ where: { id: companyIdParam } });
      return sendJson(res, 200, {
        success: true,
        message: "Company and all associated data deleted successfully.",
      });
    }
  }

  return sendJson(res, 405, { error: "Method Not Allowed" });
}

