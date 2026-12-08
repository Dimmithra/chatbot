import type { IncomingMessage } from "node:http";

export function sanitizeText(input: string): string {
  if (!input) return "";
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

function extractHostname(value: string | null | undefined): string {
  if (!value) return "";
  const hostname = value.toLowerCase().trim();
  try {
    if (hostname.startsWith("http://") || hostname.startsWith("https://")) {
      return new URL(hostname).hostname;
    }
    return hostname.split("/")[0].split(":")[0];
  } catch {
    return hostname.replace(/https?:\/\//, "").split("/")[0].split(":")[0];
  }
}

export function isDomainAllowed(
  requestUrlOrHeader: string | null | undefined,
  allowedDomains: unknown,
  appHostHeader?: string | null
): boolean {
  if (!requestUrlOrHeader) {
    return true;
  }

  const hostname = extractHostname(requestUrlOrHeader);
  const appHost = extractHostname(appHostHeader);
  const envAppHost = extractHostname(
    process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL
  );

  if (
    (appHost && hostname === appHost) ||
    (envAppHost && hostname === envAppHost)
  ) {
    return true;
  }

  let domainsList: string[] = [];
  if (Array.isArray(allowedDomains)) {
    domainsList = allowedDomains.map((d) => String(d).toLowerCase().trim());
  } else if (typeof allowedDomains === "string") {
    try {
      const parsed = JSON.parse(allowedDomains);
      if (Array.isArray(parsed)) {
        domainsList = parsed.map((d) => String(d).toLowerCase().trim());
      }
    } catch {
      domainsList = [allowedDomains.toLowerCase().trim()];
    }
  }

  if (domainsList.includes("*")) return true;

  for (const domain of domainsList) {
    const cleanDomain = domain
      .replace(/^https?:\/\//, "")
      .split("/")[0]
      .split(":")[0];

    if (hostname === cleanDomain) return true;
    if (cleanDomain.startsWith("*.") && hostname.endsWith(cleanDomain.slice(1))) {
      return true;
    }
    if (
      (cleanDomain === "localhost" || cleanDomain === "127.0.0.1") &&
      (hostname === "localhost" || hostname === "127.0.0.1")
    ) {
      return true;
    }
  }

  return false;
}

export function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.length > 0) {
    return realIp.trim();
  }
  return req.socket.remoteAddress || "127.0.0.1";
}

