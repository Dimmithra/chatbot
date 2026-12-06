import prisma from "./db";

export interface DeliveryStatus {
  enabled: boolean;
  target: string | null;
  status: "sent" | "ready_wa_link" | "preview_logged" | "skipped" | "error";
  waMeUrl?: string;
  detail?: string;
}

export interface ReportResult {
  companyId: string;
  sessionCount: number;
  email: DeliveryStatus;
  whatsapp: DeliveryStatus;
  sentAt: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function deliverEmail(
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string
): Promise<DeliveryStatus> {
  const resendKey = process.env.RESEND_API_KEY;
  const emailFrom = process.env.EMAIL_FROM || "reports@tenantchat.local";
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL;

  try {
    if (resendKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [to],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return {
          enabled: true,
          target: to,
          status: "error",
          detail: `Resend HTTP ${res.status}: ${errText.slice(0, 120)}`,
        };
      }
      return { enabled: true, target: to, status: "sent" };
    }

    if (webhookUrl) {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, subject, text: textBody, html: htmlBody }),
      });
      if (!res.ok) {
        return {
          enabled: true,
          target: to,
          status: "error",
          detail: `Webhook HTTP ${res.status}`,
        };
      }
      return { enabled: true, target: to, status: "sent" };
    }

    console.log(
      `[report-scheduler] Email preview to ${to} | Subject: ${subject}\n${textBody}`
    );
    return {
      enabled: true,
      target: to,
      status: "preview_logged",
      detail:
        "Logged in server console (set RESEND_API_KEY or EMAIL_WEBHOOK_URL in .env to send live emails).",
    };
  } catch (err) {
    return {
      enabled: true,
      target: to,
      status: "error",
      detail: err instanceof Error ? err.message : "Email delivery error",
    };
  }
}

async function deliverWhatsapp(
  toPhone: string,
  textBody: string
): Promise<DeliveryStatus> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL;
  const normalizedPhone = toPhone.replace(/[^\d+]/g, "");
  const digitsOnly = normalizedPhone.replace(/^\+/, "");
  const waMeUrl = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(
    textBody.slice(0, 3500)
  )}`;

  try {
    if (accessToken && phoneNumberId) {
      const res = await fetch(
        `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: digitsOnly,
            type: "text",
            text: { body: textBody.slice(0, 4096) },
          }),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        return {
          enabled: true,
          target: toPhone,
          status: "error",
          waMeUrl,
          detail: `WhatsApp API HTTP ${res.status}: ${errText.slice(0, 120)}`,
        };
      }
      return { enabled: true, target: toPhone, status: "sent", waMeUrl };
    }

    if (webhookUrl) {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: normalizedPhone, message: textBody }),
      });
      if (!res.ok) {
        return {
          enabled: true,
          target: toPhone,
          status: "error",
          waMeUrl,
          detail: `Webhook HTTP ${res.status}`,
        };
      }
      return { enabled: true, target: toPhone, status: "sent", waMeUrl };
    }

    console.log(
      `[report-scheduler] WhatsApp report prepared for ${normalizedPhone}:\n${textBody}`
    );
    return {
      enabled: true,
      target: toPhone,
      status: "ready_wa_link",
      waMeUrl,
      detail: "Ready to send directly to mobile number via WhatsApp.",
    };
  } catch (err) {
    return {
      enabled: true,
      target: toPhone,
      status: "error",
      waMeUrl,
      detail: err instanceof Error ? err.message : "WhatsApp delivery error",
    };
  }
}

export async function sendCompanyChatReport(
  companyId: string
): Promise<ReportResult> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
  });

  if (!company) {
    throw new Error("Company not found");
  }

  const intervalHours = Math.max(1, company.reportIntervalHours || 24);
  const sinceDate =
    company.lastReportSentAt ??
    new Date(Date.now() - intervalHours * 60 * 60 * 1000);

  const sessions = await prisma.chatSession.findMany({
    where: {
      companyId: company.id,
      startedAt: { gte: sinceDate },
    },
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
    `Interval: Every ${intervalHours} hour(s)`,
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
      if (s.interactions.length === 0) {
        lines.push("   • No questions selected");
      } else {
        for (const item of s.interactions) {
          const rating =
            item.helpful === true
              ? " [Helpful: Yes]"
              : item.helpful === false
              ? " [Helpful: No]"
              : "";
          lines.push(`   • Q: ${item.questionText}${rating}`);
        }
      }
      lines.push("");
    });
  }

  const textBody = lines.join("\n");
  const htmlBody = `<div style="font-family:sans-serif;line-height:1.5;color:#0f172a">
    <h2 style="margin-bottom:4px">${escapeHtml(headerLine)}</h2>
    <p style="color:#64748b;font-size:12px;margin-top:0">Period: ${escapeHtml(
      sinceDate.toLocaleString()
    )} &rarr; ${escapeHtml(now.toLocaleString())} (Every ${intervalHours}h)</p>
    <pre style="background:#f8fafc;padding:14px;border-radius:10px;border:1px solid #e2e8f0;white-space:pre-wrap;font-size:13px">${escapeHtml(
      textBody
    )}</pre>
  </div>`;

  let emailResult: DeliveryStatus = {
    enabled: company.dailyEmailEnabled,
    target: company.reportEmail,
    status: "skipped",
  };
  if (company.dailyEmailEnabled && company.reportEmail) {
    emailResult = await deliverEmail(
      company.reportEmail,
      headerLine,
      textBody,
      htmlBody
    );
  }

  let whatsappResult: DeliveryStatus = {
    enabled: company.dailyWhatsappEnabled,
    target: company.reportWhatsapp,
    status: "skipped",
  };
  if (company.dailyWhatsappEnabled && company.reportWhatsapp) {
    whatsappResult = await deliverWhatsapp(company.reportWhatsapp, textBody);
  }

  await prisma.company.update({
    where: { id: company.id },
    data: { lastReportSentAt: now },
  });

  return {
    companyId: company.id,
    sessionCount: sessions.length,
    email: emailResult,
    whatsapp: whatsappResult,
    sentAt: now.toISOString(),
  };
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startReportScheduler(): void {
  if (schedulerTimer) return;

  const runTick = async () => {
    try {
      const companies = await prisma.company.findMany({
        where: {
          isActive: true,
          OR: [
            { dailyEmailEnabled: true },
            { dailyWhatsappEnabled: true },
          ],
        },
        select: {
          id: true,
          dailyEmailEnabled: true,
          reportEmail: true,
          dailyWhatsappEnabled: true,
          reportWhatsapp: true,
          reportIntervalHours: true,
          lastReportSentAt: true,
        },
      });

      const nowMs = Date.now();
      for (const c of companies) {
        const hasTarget =
          (c.dailyEmailEnabled && Boolean(c.reportEmail)) ||
          (c.dailyWhatsappEnabled && Boolean(c.reportWhatsapp));
        if (!hasTarget) continue;

        const intervalMs = Math.max(1, c.reportIntervalHours || 24) * 3_600_000;
        const lastMs = c.lastReportSentAt ? c.lastReportSentAt.getTime() : 0;

        if (!lastMs || nowMs - lastMs >= intervalMs) {
          await sendCompanyChatReport(c.id).catch((err) => {
            console.error(
              `[report-scheduler] Failed for company ${c.id}:`,
              err
            );
          });
        }
      }
    } catch (err) {
      console.error("[report-scheduler] Tick error:", err);
    }
  };

  schedulerTimer = setInterval(runTick, 60_000);
  schedulerTimer.unref();
  console.log("[report-scheduler] Started (checking every 60s)");
}

