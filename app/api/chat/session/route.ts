import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createSessionSchema } from "@/lib/validators";
import { rateLimiter, getClientIp } from "@/lib/rateLimit";
import { isDomainAllowed, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimiter.check(`session_create:${ip}`, 20, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parseResult = createSessionSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid input" },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Chat service is currently unavailable for this company." },
        { status: 404 }
      );
    }

    const origin = req.headers.get("origin") || req.headers.get("referer");
    const appHost =
      req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (!isDomainAllowed(origin, company.allowedDomains, appHost)) {
      return NextResponse.json(
        { error: "Access denied. Domain is not authorized to embed this chat widget." },
        { status: 403 }
      );
    }

    const cleanName = sanitizeText(name.trim());
    const cleanEmail = email && email.trim() ? email.trim().toLowerCase() : null;
    const cleanMobile = mobile && mobile.trim() ? mobile.trim() : null;
    const userAgent = req.headers.get("user-agent") || null;

    // Upsert Customer: reuse existing customer if same email or mobile for this company
    const orConditions: any[] = [];
    if (cleanEmail) orConditions.push({ email: cleanEmail });
    if (cleanMobile) orConditions.push({ mobile: cleanMobile });

    let customer = await prisma.customer.findFirst({
      where: {
        companyId: company.id,
        OR: orConditions,
      },
    });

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

    const activeQuestions = await prisma.faq.findMany({
      where: {
        companyId: company.id,
        isActive: true,
      },
      select: {
        id: true,
        question: true,
        category: true,
        sortOrder: true,
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    const greeting = `Hi ${cleanName}! Please choose a question below.`;

    return NextResponse.json({
      sessionId: session.id,
      customerName: cleanName,
      welcomeMessage: greeting,
      questions: activeQuestions,
      company: {
        name: company.name,
        logoUrl: company.logoUrl,
        themeColor: company.themeColor,
        welcomeMessage: company.welcomeMessage,
        contactInfo: company.contactInfo,
      },
    });
  } catch (err) {
    console.error("Error creating chat session:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred while starting the chat session." },
      { status: 500 }
    );
  }
}
