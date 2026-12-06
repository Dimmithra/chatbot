import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { z } from "zod";
import prisma, { checkDatabaseConnection } from "./db";
import { getClientIp, isDomainAllowed, sanitizeText } from "./security";

const PORT = Number(process.env.PORT || process.env.CHAT_SERVICE_PORT || 4002);
const HOST = process.env.HOST || "0.0.0.0";
const mobileRegex = /^\+?\d{9,15}$/;

const createSessionSchema = z
  .object({
    companyKey: z.string().min(1, "Company key is required"),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(50, "Name cannot exceed 50 characters"),
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address")
      .or(z.literal(""))
      .optional()
      .nullable(),
    mobile: z
      .string()
      .trim()
      .regex(mobileRegex, "Mobile must be 9-15 digits (optional leading +)")
      .or(z.literal(""))
      .optional()
      .nullable(),
    pageUrl: z.string().optional().nullable(),
  })
  .refine(
    (data) =>
      Boolean(data.email && data.email.trim().length > 0) ||
      Boolean(data.mobile && data.mobile.trim().length > 0),
    {
      message: "Please provide at least an email address or a mobile number.",
      path: ["email"],
    }
  );

const selectQuestionSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  faqId: z.string().min(1, "Question ID is required"),
});

const feedbackSchema = z.object({
  interactionId: z.string().min(1, "Interaction ID is required"),
  helpful: z.boolean(),
});

const endSessionSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
});

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(null);
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(null);
      }
    });
    req.on("error", () => resolve(null));
  });
}

function getHeader(req: IncomingMessage, name: string): string | null {
  const val = req.headers[name.toLowerCase()];
  if (typeof val === "string") return val;
  if (Array.isArray(val) && val.length > 0) return val[0];
  return null;
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = parsed.pathname;
  const method = (req.method || "GET").toUpperCase();

  try {
    if (method === "GET" && (pathname === "/api/chat/health" || pathname === "/health")) {
      const db = await checkDatabaseConnection();
      return sendJson(res, db.ok ? 200 : 503, {
        status: db.ok ? "ok" : "degraded",
        service: "chat-service",
        database: db.ok ? "connected" : "error",
        ...(db.error ? { error: db.error } : {}),
      });
    }

    if (method === "GET" && pathname === "/api/chat/company") {
      const companyKey = parsed.searchParams.get("companyKey");
      if (!companyKey) {
        return sendJson(res, 400, { error: "Company key is required." });
      }

      const company = await prisma.company.findUnique({
        where: { publicKey: companyKey },
        select: {
          name: true,
          isActive: true,
          allowedDomains: true,
          themeColor: true,
          logoUrl: true,
          welcomeMessage: true,
          contactInfo: true,
        },
      });

      if (!company || !company.isActive) {
        return sendJson(res, 404, {
          error: "Chat widget is unavailable for this company.",
        });
      }

      const origin = getHeader(req, "origin") || getHeader(req, "referer");
      if (!isDomainAllowed(origin, company.allowedDomains)) {
        return sendJson(res, 403, {
          error: "Domain is not authorized to embed this widget.",
        });
      }

      return sendJson(res, 200, {
        company: {
          name: company.name,
          logoUrl: company.logoUrl,
          themeColor: company.themeColor,
          welcomeMessage: company.welcomeMessage,
          contactInfo: company.contactInfo,
        },
      });
    }

    if (method === "GET" && pathname === "/api/chat/questions") {
      const sessionId = parsed.searchParams.get("sessionId");
      if (!sessionId) {
        return sendJson(res, 400, { error: "Session ID is required." });
      }

      const session = await prisma.chatSession.findUnique({
        where: { id: sessionId },
        select: { companyId: true },
      });

      if (!session) {
        return sendJson(res, 404, { error: "Session not found." });
      }

      const questions = await prisma.faq.findMany({
        where: { companyId: session.companyId, isActive: true },
        select: { id: true, question: true, category: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });

      return sendJson(res, 200, { questions });
    }

    if (method === "POST" && pathname === "/api/chat/session") {
      const body = await readJsonBody(req);
      const parseResult = createSessionSchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, {
          error: parseResult.error.errors[0]?.message || "Invalid input",
        });
      }

      const { companyKey, name, email, mobile, pageUrl } = parseResult.data;
      const company = await prisma.company.findUnique({
        where: { publicKey: companyKey },
        select: {
          id: true,
          name: true,
          isActive: true,
          allowedDomains: true,
          themeColor: true,
          logoUrl: true,
          welcomeMessage: true,
          contactInfo: true,
        },
      });

      if (!company || !company.isActive) {
        return sendJson(res, 404, {
          error: "Chat service is currently unavailable for this company.",
        });
      }

      const origin = getHeader(req, "origin") || getHeader(req, "referer");
      if (!isDomainAllowed(origin, company.allowedDomains)) {
        return sendJson(res, 403, {
          error:
            "Access denied. Domain is not authorized to embed this chat widget.",
        });
      }

      const cleanName = sanitizeText(name.trim());
      const cleanEmail =
        email && email.trim() ? email.trim().toLowerCase() : null;
      const cleanMobile = mobile && mobile.trim() ? mobile.trim() : null;
      const userAgent = getHeader(req, "user-agent");
      const ip = getClientIp(req);

      const orConditions: any[] = [];
      if (cleanEmail) orConditions.push({ email: cleanEmail });
      if (cleanMobile) orConditions.push({ mobile: cleanMobile });

      const [existingCustomer, activeQuestions] = await Promise.all([
        prisma.customer.findFirst({
          where: { companyId: company.id, OR: orConditions },
        }),
        prisma.faq.findMany({
          where: { companyId: company.id, isActive: true },
          select: { id: true, question: true, category: true, sortOrder: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        }),
      ]);

      let customer = existingCustomer;
      if (customer) {
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data: {
            name: cleanName,
            email: cleanEmail || customer.email,
            mobile: cleanMobile || customer.mobile,
            lastSeenAt: new Date(),
            totalChats: { increment: 1 },
          },
        });
      } else {
        customer = await prisma.customer.create({
          data: {
            companyId: company.id,
            name: cleanName,
            email: cleanEmail,
            mobile: cleanMobile,
            totalChats: 1,
          },
        });
      }

      const session = await prisma.chatSession.create({
        data: {
          companyId: company.id,
          customerId: customer.id,
          pageUrl: pageUrl ? sanitizeText(pageUrl) : null,
          ipAddress: ip,
          userAgent,
          status: "ACTIVE",
        },
      });

      return sendJson(res, 200, {
        sessionId: session.id,
        customerName: cleanName,
        welcomeMessage: `Hi ${cleanName}! Please choose a question below.`,
        questions: activeQuestions,
        company: {
          name: company.name,
          logoUrl: company.logoUrl,
          themeColor: company.themeColor,
          welcomeMessage: company.welcomeMessage,
          contactInfo: company.contactInfo,
        },
      });
    }

    if (method === "POST" && pathname === "/api/chat/select") {
      const body = await readJsonBody(req);
      const parseResult = selectQuestionSchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, {
          error:
            parseResult.error.errors[0]?.message || "Invalid selection.",
        });
      }

      const { sessionId, faqId } = parseResult.data;
      const session = await prisma.chatSession.findUnique({
        where: { id: sessionId },
        include: { company: { select: { id: true, isActive: true } } },
      });

      if (!session || !session.company || !session.company.isActive) {
        return sendJson(res, 404, {
          error: "Chat session is invalid or unavailable.",
        });
      }

      const faq = await prisma.faq.findFirst({
        where: { id: faqId, companyId: session.companyId, isActive: true },
        include: {
          answers: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            include: {
              nextFaq: {
                select: {
                  id: true,
                  question: true,
                  category: true,
                  sortOrder: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });

      if (!faq) {
        return sendJson(res, 404, {
          error: "Selected question is not available.",
        });
      }

      const answersList = faq.answers.map((a) => a.answer);
      const answerOptions = faq.answers.map((a) => ({
        id: a.id,
        answer: a.answer,
        nextFaq:
          a.nextFaq && a.nextFaq.isActive
            ? {
                id: a.nextFaq.id,
                question: a.nextFaq.question,
                category: a.nextFaq.category,
                sortOrder: a.nextFaq.sortOrder,
              }
            : null,
      }));
      const interaction = await prisma.chatInteraction.create({
        data: {
          sessionId: session.id,
          companyId: session.companyId,
          customerId: session.customerId,
          faqId: faq.id,
          questionText: faq.question,
          answersSnapshot: answersList,
        },
      });

      return sendJson(res, 200, {
        interactionId: interaction.id,
        question: faq.question,
        answers: answersList,
        answerOptions,
        createdAt: interaction.createdAt.toISOString(),
      });
    }

    if (method === "GET" && pathname === "/api/chat/history") {
      const sessionId = parsed.searchParams.get("sessionId");
      if (!sessionId) {
        return sendJson(res, 400, {
          error: "Session ID parameter is required.",
        });
      }

      const session = await prisma.chatSession.findUnique({
        where: { id: sessionId },
        include: {
          customer: { select: { name: true, email: true, mobile: true } },
          company: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              themeColor: true,
              welcomeMessage: true,
              contactInfo: true,
            },
          },
          interactions: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              faqId: true,
              questionText: true,
              answersSnapshot: true,
              helpful: true,
              createdAt: true,
            },
          },
        },
      });

      if (!session) {
        return sendJson(res, 404, { error: "Session not found." });
      }

      const questions = await prisma.faq.findMany({
        where: { companyId: session.companyId, isActive: true },
        select: { id: true, question: true, category: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });

      return sendJson(res, 200, {
        sessionId: session.id,
        status: session.status,
        customerName: session.customer.name,
        endedAt: session.endedAt,
        company: session.company,
        questions,
        interactions: session.interactions.map((item) => ({
          id: item.id,
          faqId: item.faqId,
          questionText: item.questionText,
          answers: Array.isArray(item.answersSnapshot)
            ? (item.answersSnapshot as string[])
            : [],
          helpful: item.helpful,
          createdAt: item.createdAt.toISOString(),
        })),
      });
    }

    if (method === "POST" && pathname === "/api/chat/feedback") {
      const body = await readJsonBody(req);
      const parseResult = feedbackSchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, {
          error: parseResult.error.errors[0]?.message || "Invalid feedback.",
        });
      }

      const { interactionId, helpful } = parseResult.data;
      const existing = await prisma.chatInteraction.findUnique({
        where: { id: interactionId },
      });

      if (!existing) {
        return sendJson(res, 404, { error: "Interaction not found." });
      }

      await prisma.chatInteraction.update({
        where: { id: interactionId },
        data: { helpful },
      });

      return sendJson(res, 200, { success: true, helpful });
    }

    if (method === "POST" && pathname === "/api/chat/end") {
      const body = await readJsonBody(req);
      const parseResult = endSessionSchema.safeParse(body);
      if (!parseResult.success) {
        return sendJson(res, 400, { error: "Session ID is required" });
      }

      const existing = await prisma.chatSession.findUnique({
        where: { id: parseResult.data.sessionId },
        select: { id: true, status: true },
      });

      if (!existing) {
        return sendJson(res, 404, { error: "Session not found" });
      }

      if (existing.status !== "ENDED") {
        await prisma.chatSession.update({
          where: { id: existing.id },
          data: { endedAt: new Date(), status: "ENDED" },
        });
      }

      return sendJson(res, 200, {
        success: true,
        message: "Chat ended and saved.",
      });
    }

    return sendJson(res, 404, {
      error: "Not Found",
      service: "chat-service",
      path: pathname,
    });
  } catch (err) {
    console.error("[chat-service] Error:", err);
    return sendJson(res, 500, {
      error: "Internal server error",
      service: "chat-service",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[chat-service] listening on http://${HOST}:${PORT}`);
  prisma.$connect().catch((err) => {
    console.error("[chat-service] Initial DB connect failed:", err);
  });
});

