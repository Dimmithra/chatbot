import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { companySettingsSchema } from "@/lib/validators";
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

    if (!targetCompanyId) {
      return NextResponse.json(
        { error: "Company context required." },
        { status: 400 }
      );
    }

    const company = await prisma.company.findUnique({
      where: { id: targetCompanyId },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found." }, { status: 404 });
    }

    const reqHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
    const reqProto = req.headers.get("x-forwarded-proto") || "https";
    const configuredAppUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
    const isLocalConfigured =
      !configuredAppUrl || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(configuredAppUrl);
    const appUrl =
      !isLocalConfigured
        ? configuredAppUrl.replace(/\/+$/, "")
        : reqHost
        ? `${reqProto}://${reqHost}`
        : "http://localhost:3000";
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

    return NextResponse.json({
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
  } catch (err) {
    console.error("Error loading company settings:", err);
    return NextResponse.json(
      { error: "Failed to load company settings." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const body = await req.json();

    const parseResult = companySettingsSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid settings input." },
        { status: 400 }
      );
    }

    let targetCompanyId = companyId;
    if (role === Role.SUPER_ADMIN && body.companyId) {
      targetCompanyId = body.companyId;
    }

    if (!targetCompanyId) {
      return NextResponse.json(
        { error: "Company context required." },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Please enter a target email address when Email Reports are enabled." },
        { status: 400 }
      );
    }

    if (dailyWhatsappEnabled && !reportWhatsapp?.trim()) {
      return NextResponse.json(
        { error: "Please enter a target WhatsApp number when WhatsApp Reports are enabled." },
        { status: 400 }
      );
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

    return NextResponse.json({
      success: true,
      message: "Company settings updated successfully.",
      company: updated,
    });
  } catch (err) {
    console.error("Error updating company settings:", err);
    return NextResponse.json(
      { error: "Failed to update company settings." },
      { status: 500 }
    );
  }
}
