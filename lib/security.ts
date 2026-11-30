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

export function isDomainAllowed(
  requestUrlOrHeader: string | null | undefined,
  allowedDomains: string[] | any
): boolean {
  if (!requestUrlOrHeader) {
    // If no origin or referer (e.g. direct test or server-to-server), allow localhost in dev
    return process.env.NODE_ENV !== "production";
  }

  // Parse hostname from URL or header
  let hostname = requestUrlOrHeader.toLowerCase();
  try {
    if (hostname.startsWith("http://") || hostname.startsWith("https://")) {
      const url = new URL(hostname);
      hostname = url.hostname;
    } else {
      // It might be pure domain:port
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

