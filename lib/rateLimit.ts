interface RateLimitEntry {
  count: number;
  resetTime: number;
}

class MemoryRateLimiter {
  private map = new Map<string, RateLimitEntry>();

  constructor() {
    // Run cleanup every 5 minutes to prevent memory leaks
    if (typeof setInterval !== "undefined") {
      setInterval(() => this.cleanup(), 5 * 60 * 1000);
    }
  }

  public check(
    key: string,
    limit: number,
    windowMs: number
  ): { success: boolean; remaining: number; reset: number } {
    const now = Date.now();
    const record = this.map.get(key);

    if (!record || now > record.resetTime) {
      this.map.set(key, {
        count: 1,
        resetTime: now + windowMs,
      });
      return { success: true, remaining: limit - 1, reset: now + windowMs };
    }

    if (record.count < limit) {
      record.count += 1;
      return {
        success: true,
        remaining: limit - record.count,
        reset: record.resetTime,
      };
    }

    return {
      success: false,
      remaining: 0,
      reset: record.resetTime,
    };
  }

  private cleanup() {
    const now = Date.now();
    this.map.forEach((value, key) => {
      if (now > value.resetTime) {
        this.map.delete(key);
      }
    });
  }
}

export const rateLimiter = new MemoryRateLimiter();

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  return "127.0.0.1";
}
