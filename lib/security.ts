/**
 * Security utilities:
 * - Domain validation against Company allowedDomains
 * - XSS input sanitization
 * - CSP / frame-ancestors headers
 */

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
  let hostname = value.toLowerCase().trim();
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
  allowedDomains: string[] | any,
  appHostHeader?: string | null
): boolean {
  if (!requestUrlOrHeader) {
    // If no origin or referer (e.g. direct test or server-to-server), allow
    return true;
  }

  const hostname = extractHostname(requestUrlOrHeader);
  const appHost = extractHostname(appHostHeader);
  const envAppHost = extractHostname(
    process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL
  );

  // Always allow same-origin requests (e.g. Settings Live Preview & direct widget URL)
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

  if (domainsList.includes("*")) {
    return true;
  }

  for (const domain of domainsList) {
    const cleanDomain = domain.replace(/^https?:\/\//, "").split("/")[0].split(":")[0];

    // Exact match
    if (hostname === cleanDomain) return true;

    // Wildcard subdomain support: *.example.com
    if (cleanDomain.startsWith("*.") && hostname.endsWith(cleanDomain.slice(1))) {
      return true;
    }

    // Localhost / 127.0.0.1 handling
    if ((cleanDomain === "localhost" || cleanDomain === "127.0.0.1") && 
        (hostname === "localhost" || hostname === "127.0.0.1")) {
      return true;
    }
  }

  return false;
}

export function buildFrameAncestorsCSP(allowedDomains: any): string {
  let domains: string[] = [];
  if (Array.isArray(allowedDomains)) {
    domains = allowedDomains.map((d) => String(d).trim());
  } else if (typeof allowedDomains === "string") {
    try {
      const parsed = JSON.parse(allowedDomains);
      if (Array.isArray(parsed)) {
        domains = parsed.map((d) => String(d).trim());
      }
    } catch {
      domains = [allowedDomains.trim()];
    }
  }

  if (domains.includes("*")) {
    return "frame-ancestors *;";
  }

  // Format valid CSP origins
  const origins = domains.map((d) => {
    if (d === "localhost" || d === "127.0.0.1") {
      return `http://${d}:* https://${d}:*`;
    }
    if (d.startsWith("http://") || d.startsWith("https://")) {
      return d;
    }
    return `https://${d} http://${d}`;
  });

  // Always include 'self'
  return `frame-ancestors 'self' ${origins.join(" ")};`;
}

