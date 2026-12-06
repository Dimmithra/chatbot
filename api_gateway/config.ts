export interface ServiceRoute {
  name: "auth" | "chat" | "admin" | "client";
  prefix: string;
  targetUrl: string;
  healthPath: string;
  description: string;
  rateLimit: {
    limit: number;
    windowMs: number;
  };
}

export interface GatewayConfig {
  port: number;
  host: string;
  timeoutMs: number;
  corsOrigins: string[];
  services: ServiceRoute[];
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadGatewayConfig(): GatewayConfig {
  const clientUrl =
    process.env.CLIENT_SERVICE_URL ||
    process.env.UI_SERVICE_URL ||
    "http://localhost:3001";
  const authUrl = process.env.AUTH_SERVICE_URL || "http://localhost:4001";
  const chatUrl = process.env.CHAT_SERVICE_URL || "http://localhost:4002";
  const adminUrl = process.env.ADMIN_SERVICE_URL || "http://localhost:4003";

  const rateLimitMax = parseIntEnv(process.env.GATEWAY_RATE_LIMIT_MAX, 120);
  const corsRaw = process.env.GATEWAY_CORS_ORIGINS || "*";
  const corsOrigins = corsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const services: ServiceRoute[] = [
    {
      name: "auth",
      prefix: "/api/auth",
      targetUrl: authUrl,
      healthPath: "/api/auth/health",
      description: "Authentication & session microservice",
      rateLimit: { limit: Math.min(rateLimitMax, 40), windowMs: 60_000 },
    },
    {
      name: "chat",
      prefix: "/api/chat",
      targetUrl: chatUrl,
      healthPath: "/api/chat/health",
      description: "Chatbot widget & conversation microservice",
      rateLimit: { limit: rateLimitMax, windowMs: 60_000 },
    },
    {
      name: "admin",
      prefix: "/api/admin",
      targetUrl: adminUrl,
      healthPath: "/api/admin/health",
      description: "Admin management & analytics microservice",
      rateLimit: { limit: rateLimitMax, windowMs: 60_000 },
    },
    {
      name: "client",
      prefix: "/",
      targetUrl: clientUrl,
      healthPath: "/",
      description: "Next.js Client UI (Admin & Chat Widget)",
      rateLimit: { limit: rateLimitMax * 3, windowMs: 60_000 },
    },
  ];

  return {
    port: parseIntEnv(process.env.GATEWAY_PORT, 3000),
    host: process.env.GATEWAY_HOST || "0.0.0.0",
    timeoutMs: parseIntEnv(process.env.GATEWAY_TIMEOUT_MS, 30_000),
    corsOrigins,
    services,
  };
}

export function matchServiceRoute(
  pathname: string,
  services: ServiceRoute[]
): ServiceRoute {
  for (const service of services) {
    if (service.prefix === "/") continue;
    if (
      pathname === service.prefix ||
      pathname.startsWith(`${service.prefix}/`)
    ) {
      return service;
    }
  }
  return services[services.length - 1];
}

