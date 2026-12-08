import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { rateLimiter, getClientIp } from "@/lib/rateLimit";
import { isDomainAllowed } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimiter.check(`company_info:${ip}`, 60, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }

    const { searchParams } = new URL(req.url);
    const companyKey = searchParams.get("companyKey");

    if (!companyKey) {
      return NextResponse.json(
        { error: "Company key is required." },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Chat widget is unavailable for this company." },
        { status: 404 }
      );
    }

    const origin = req.headers.get("origin") || req.headers.get("referer");
    const appHost =
      req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (!isDomainAllowed(origin, company.allowedDomains, appHost)) {
      return NextResponse.json(
        { error: "Domain is not authorized to embed this widget." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      company: {
        name: company.name,
        logoUrl: company.logoUrl,
        themeColor: company.themeColor,
        welcomeMessage: company.welcomeMessage,
        contactInfo: company.contactInfo,
      },
    });
  } catch (err) {
    console.error("Error fetching company widget info:", err);
    return NextResponse.json(
      { error: "Failed to load widget configuration." },
      { status: 500 }
    );
  }
}

