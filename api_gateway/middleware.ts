import type { IncomingMessage, ServerResponse } from "node:http";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export class GatewayRateLimiter {
  private buckets = new Map<string, RateLimitBucket>();

  constructor() {
    const timer = setInterval(() => this.cleanup(), 5 * 60_000);
    timer.unref();
  }

  public check(
    key: string,
    limit: number,
    windowMs: number
  ): { allowed: boolean; remaining: number; resetAt: number } {
    const now = Date.now();
    const bucket = this.buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      const resetAt = now + windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return { allowed: true, remaining: limit - 1, resetAt };
    }

    if (bucket.count < limit) {
      bucket.count += 1;
      return {
        allowed: true,
        remaining: limit - bucket.count,
        resetAt: bucket.resetAt,
      };
    }

    return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets.entries()) {
      if (now >= bucket.resetAt) {
        this.buckets.delete(key);
      }
    }
  }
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

export function applyCorsHeaders(
  req: IncomingMessage,
  res: ServerResponse,
  allowedOrigins: string[]
): void {
  const origin = req.headers.origin;

  if (allowedOrigins.includes("*")) {
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
  } else if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, DELETE, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, X-Client-Source, X-Request-Id"
  );
  res.setHeader("Access-Control-Allow-Credentials", "true");
}

export function hasSessionCookie(req: IncomingMessage): boolean {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return false;
  return (
    cookieHeader.includes("next-auth.session-token=") ||
    cookieHeader.includes("__Secure-next-auth.session-token=")
  );
}

export function logGatewayRequest(
  requestId: string,
  method: string,
  url: string,
  serviceName: string,
  statusCode: number,
  durationMs: number
): void {
  console.log(
    `[gateway] ${method} ${url} -> ${serviceName} (${statusCode}) ${durationMs}ms [${requestId}]`
  );
}

