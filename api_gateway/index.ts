import crypto from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { loadGatewayConfig, matchServiceRoute, type ServiceRoute } from "./config";
import {
  applyCorsHeaders,
  GatewayRateLimiter,
  getClientIp,
} from "./middleware";
import { proxyHttpRequest, proxyWebSocketUpgrade } from "./proxy";

const config = loadGatewayConfig();
const rateLimiter = new GatewayRateLimiter();
const startedAt = Date.now();

async function probeServiceHealth(
  service: ServiceRoute
): Promise<{ status: "up" | "down"; latencyMs: number; detail?: string }> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `${service.targetUrl.replace(/\/$/, "")}${service.healthPath}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    const latencyMs = Date.now() - start;
    if (res.ok) {
      return { status: "up", latencyMs };
    }
    return {
      status: "down",
      latencyMs,
      detail: `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      status: "down",
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : "Unreachable",
    };
  }
}

async function handleGatewayHealth(
  _req: IncomingMessage,
  res: ServerResponse,
  requestId: string
): Promise<void> {
  const probes = await Promise.all(
    config.services.map(async (svc) => ({
      svc,
      probe: await probeServiceHealth(svc),
    }))
  );

  const servicesStatus: Record<string, unknown> = {};
  let allUp = true;

  for (const { svc, probe } of probes) {
    if (probe.status !== "up") allUp = false;
    servicesStatus[svc.name] = {
      prefix: svc.prefix,
      targetUrl: svc.targetUrl,
      status: probe.status,
      latencyMs: probe.latencyMs,
      ...(probe.detail ? { detail: probe.detail } : {}),
    };
  }

  res.writeHead(allUp ? 200 : 503, {
    "Content-Type": "application/json",
    "x-request-id": requestId,
    "x-gateway-service": "api_gateway",
  });
  res.end(
    JSON.stringify({
      status: allUp ? "healthy" : "degraded",
      gateway: {
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        port: config.port,
      },
      services: servicesStatus,
    })
  );
}

function handleServiceRegistry(
  _req: IncomingMessage,
  res: ServerResponse,
  requestId: string
): void {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "x-request-id": requestId,
    "x-gateway-service": "api_gateway",
  });
  res.end(
    JSON.stringify({
      gateway: {
        port: config.port,
        timeoutMs: config.timeoutMs,
      },
      services: config.services.map((s) => ({
        name: s.name,
        prefix: s.prefix,
        targetUrl: s.targetUrl,
        description: s.description,
        rateLimit: s.rateLimit,
      })),
    })
  );
}

const server = http.createServer(async (req, res) => {
  const requestId =
    (typeof req.headers["x-request-id"] === "string" &&
      req.headers["x-request-id"]) ||
    crypto.randomUUID();

  applyCorsHeaders(req, res, config.corsOrigins);

  if (req.method === "OPTIONS") {
    res.writeHead(204, { "x-request-id": requestId });
    res.end();
    return;
  }

  const parsedUrl = new URL(
    req.url || "/",
    `http://${req.headers.host || "localhost"}`
  );
  const pathname = parsedUrl.pathname;

  if (pathname === "/gateway/health" || pathname === "/health") {
    await handleGatewayHealth(req, res, requestId);
    return;
  }

  if (pathname === "/gateway/services") {
    handleServiceRegistry(req, res, requestId);
    return;
  }

  const service = matchServiceRoute(pathname, config.services);

  const clientIp = getClientIp(req);
  const rateResult = rateLimiter.check(
    `${service.name}:${clientIp}`,
    service.rateLimit.limit,
    service.rateLimit.windowMs
  );

  res.setHeader("X-RateLimit-Limit", String(service.rateLimit.limit));
  res.setHeader("X-RateLimit-Remaining", String(rateResult.remaining));
  res.setHeader(
    "X-RateLimit-Reset",
    String(Math.ceil(rateResult.resetAt / 1000))
  );

  if (!rateResult.allowed) {
    const retryAfter = Math.max(
      1,
      Math.ceil((rateResult.resetAt - Date.now()) / 1000)
    );
    res.writeHead(429, {
      "Content-Type": "application/json",
      "Retry-After": String(retryAfter),
      "x-request-id": requestId,
      "x-gateway-service": "api_gateway",
    });
    res.end(
      JSON.stringify({
        error: "Too Many Requests",
        service: service.name,
        retryAfterSeconds: retryAfter,
        requestId,
      })
    );
    return;
  }

  proxyHttpRequest(
    req,
    res,
    service.targetUrl,
    service.name,
    requestId,
    config.timeoutMs
  );
});

server.on("upgrade", (req, socket, head) => {
  const parsedUrl = new URL(
    req.url || "/",
    `http://${req.headers.host || "localhost"}`
  );
  const service = matchServiceRoute(parsedUrl.pathname, config.services);
  proxyWebSocketUpgrade(req, socket, head, service.targetUrl);
});

server.listen(config.port, config.host, () => {
  console.log(
    `[api_gateway] listening on http://${config.host}:${config.port}`
  );
  for (const svc of config.services) {
    console.log(
      `[api_gateway]   route ${svc.prefix.padEnd(12)} -> ${svc.name} (${svc.targetUrl})`
    );
  }
});

function shutdown(signal: string): void {
  console.log(`[api_gateway] Received ${signal}, shutting down...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

