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

export function isDomainAllowed(
  requestUrlOrHeader: string | null | undefined,
  allowedDomains: unknown
): boolean {
  if (!requestUrlOrHeader) {
    return process.env.NODE_ENV !== "production";
  }

  let hostname = requestUrlOrHeader.toLowerCase();
  try {
    if (hostname.startsWith("http://") || hostname.startsWith("https://")) {
      hostname = new URL(hostname).hostname;
    } else {
      hostname = hostname.split(":")[0];
    }
  } catch {
    hostname = hostname.replace(/https?:\/\//, "").split("/")[0].split(":")[0];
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

