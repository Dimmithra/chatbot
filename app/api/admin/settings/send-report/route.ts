import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const body = await req.json().catch(() => ({}));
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

    const company = await prisma.company.findUnique({
      where: { id: targetCompanyId },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found." }, { status: 404 });
    }

    if (
      !(company.dailyEmailEnabled && company.reportEmail) &&
      !(company.dailyWhatsappEnabled && company.reportWhatsapp)
    ) {
      return NextResponse.json(
        {
          error:
            "Enable Email or WhatsApp reports and save a recipient before sending.",
        },
        { status: 400 }
      );
    }

    const intervalHours = Math.max(1, company.reportIntervalHours || 24);
    const sinceDate =
      company.lastReportSentAt ??
      new Date(Date.now() - intervalHours * 60 * 60 * 1000);

    const sessions = await prisma.chatSession.findMany({
      where: { companyId: company.id, startedAt: { gte: sinceDate } },
      include: {
        customer: { select: { name: true, email: true, mobile: true } },
        interactions: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { startedAt: "desc" },
    });

    const now = new Date();
    const headerLine = `${company.name} — Customer Chat Report (${sessions.length} chat${
      sessions.length === 1 ? "" : "s"
    })`;
    const lines: string[] = [
      headerLine,
      `Period: ${sinceDate.toLocaleString()} -> ${now.toLocaleString()}`,
      "",
    ];

    if (sessions.length === 0) {
      lines.push("No new customer chats during this period.");
    } else {
      sessions.forEach((s, idx) => {
        const contactParts = [s.customer.email, s.customer.mobile].filter(
          Boolean
        );
        lines.push(
          `${idx + 1}. ${s.customer.name} (${
            contactParts.join(" / ") || "No contact"
          }) — ${s.status} at ${s.startedAt.toLocaleString()}`
        );
        for (const item of s.interactions) {
          lines.push(`   • Q: ${item.questionText}`);
        }
        lines.push("");
      });
    }

    const textBody = lines.join("\n");

    let waMeUrl: string | undefined;
    let whatsappStatus: "sent" | "ready_wa_link" | "skipped" = "skipped";
    if (company.dailyWhatsappEnabled && company.reportWhatsapp) {
      const digitsOnly = company.reportWhatsapp.replace(/[^\d]/g, "");
      waMeUrl = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(
        textBody.slice(0, 3500)
      )}`;
      whatsappStatus = "ready_wa_link";
    }

    await prisma.company.update({
      where: { id: company.id },
      data: { lastReportSentAt: now },
    });

    return NextResponse.json({
      success: true,
      result: {
        companyId: company.id,
        sessionCount: sessions.length,
        whatsapp: {
          enabled: company.dailyWhatsappEnabled,
          target: company.reportWhatsapp,
          status: whatsappStatus,
          waMeUrl,
        },
        sentAt: now.toISOString(),
      },
    });
  } catch (err) {
    console.error("Error sending chat report:", err);
    return NextResponse.json(
      { error: "Failed to generate chat report." },
      { status: 500 }
    );
  }
}

