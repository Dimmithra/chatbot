import http, { type IncomingMessage, type ServerResponse } from "node:http";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { encode, decode } from "next-auth/jwt";
import { Role } from "@prisma/client";
import { z } from "zod";
import prisma, { checkDatabaseConnection } from "./db";

const PORT = Number(process.env.PORT || process.env.AUTH_SERVICE_PORT || 4001);
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days
const SESSION_COOKIE = "next-auth.session-token";
const SECURE_SESSION_COOKIE = "__Secure-next-auth.session-token";
const CSRF_COOKIE = "next-auth.csrf-token";

const registerSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(100, "Company name cannot exceed 100 characters"),
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name cannot exceed 100 characters"),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password cannot exceed 100 characters"),
});

function getSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    "e405d4b47e45447ea875d9cfaecfc8a9fa67c9c22da2b7a9db720f182c68a4d2"
  );
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string | string[]>
): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

async function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function parseBody(req: IncomingMessage): Promise<Record<string, any>> {
  const raw = await readRawBody(req);
  if (!raw) return {};
  const contentType = (req.headers["content-type"] || "").toLowerCase();
  if (contentType.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(raw).entries());
  }
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

async function handleGetSession(req: IncomingMessage, res: ServerResponse) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE] || cookies[SECURE_SESSION_COOKIE];
  if (!token) {
    return sendJson(res, 200, {});
  }

  try {
    const decoded = await decode({ token, secret: getSecret() });
    if (!decoded || !decoded.id) {
      return sendJson(res, 200, {});
    }

    const expMs =
      typeof decoded.exp === "number"
        ? decoded.exp * 1000
        : Date.now() + SESSION_MAX_AGE * 1000;

    return sendJson(res, 200, {
      user: {
        id: decoded.id as string,
        name: (decoded.name as string) || null,
        email: (decoded.email as string) || null,
        role: decoded.role as Role,
        companyId: (decoded.companyId as string) ?? null,
        companyName: (decoded.companyName as string) ?? null,
      },
      expires: new Date(expMs).toISOString(),
    });
  } catch {
    return sendJson(res, 200, {});
  }
}

async function handleGetCsrf(req: IncomingMessage, res: ServerResponse) {
  const cookies = parseCookies(req);
  const existing = cookies[CSRF_COOKIE];
  if (existing) {
    const tokenPart = existing.split("|")[0];
    return sendJson(res, 200, { csrfToken: tokenPart });
  }

  const csrfToken = crypto.randomBytes(32).toString("hex");
  const hash = crypto
    .createHash("sha256")
    .update(`${csrfToken}${getSecret()}`)
    .digest("hex");
  const cookieValue = `${csrfToken}|${hash}`;

  return sendJson(
    res,
    200,
    { csrfToken },
    {
      "Set-Cookie": `${CSRF_COOKIE}=${encodeURIComponent(
        cookieValue
      )}; Path=/; HttpOnly; SameSite=Lax`,
    }
  );
}

function handleGetProviders(res: ServerResponse) {
  return sendJson(res, 200, {
    credentials: {
      id: "credentials",
      name: "Credentials",
      type: "credentials",
      signinUrl: "/api/auth/signin/credentials",
      callbackUrl: "/api/auth/callback/credentials",
    },
  });
}

async function handleCredentialsCallback(
  req: IncomingMessage,
  res: ServerResponse
) {
  const body = await parseBody(req);
  const email = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";
  const callbackUrl =
    typeof body.callbackUrl === "string" ? body.callbackUrl : "/admin";

  const fail = (message: string) =>
    sendJson(res, 401, {
      error: message,
      status: 401,
      ok: false,
      url: `/admin/login?error=${encodeURIComponent(message)}`,
    });

  if (!email || !password) {
    return fail("Please enter both email and password");
  }

  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    include: {
      company: {
        select: { id: true, name: true, isActive: true },
      },
    },
  });

  if (!user) {
    return fail("Invalid email or password");
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    return fail("Invalid email or password");
  }

  if (
    user.role === Role.COMPANY_ADMIN &&
    user.company &&
    !user.company.isActive
  ) {
    return fail(
      "Your company account has been deactivated. Please contact support."
    );
  }

  const jwtToken = await encode({
    secret: getSecret(),
    maxAge: SESSION_MAX_AGE,
    token: {
      id: user.id,
      name: user.name,
      email: user.email,
      sub: user.id,
      role: user.role,
      companyId: user.companyId,
      companyName: user.company?.name ?? null,
    },
  });

  return sendJson(
    res,
    200,
    { url: callbackUrl },
    {
      "Set-Cookie": `${SESSION_COOKIE}=${jwtToken}; Path=/; Max-Age=${SESSION_MAX_AGE}; HttpOnly; SameSite=Lax`,
    }
  );
}

async function handleSignout(_req: IncomingMessage, res: ServerResponse) {
  return sendJson(
    res,
    200,
    { url: "/admin/login" },
    {
      "Set-Cookie": [
        `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
        `${SECURE_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
      ],
    }
  );
}

async function handleRegister(req: IncomingMessage, res: ServerResponse) {
  const body = await parseBody(req);
  const parseResult = registerSchema.safeParse(body);
  if (!parseResult.success) {
    return sendJson(res, 400, {
      error: parseResult.error.errors[0]?.message || "Invalid input",
    });
  }

  const { companyName, name, email, password } = parseResult.data;
  const normalizedEmail = email.toLowerCase().trim();

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingUser) {
    return sendJson(res, 409, {
      error: "An account with this email address already exists.",
    });
  }

  const publicKey = "pk_" + crypto.randomBytes(12).toString("hex");
  const passwordHash = await bcrypt.hash(password, 10);

  const company = await prisma.company.create({
    data: {
      name: companyName,
      publicKey,
      allowedDomains: ["localhost", "127.0.0.1"],
      themeColor: "#2563EB",
      welcomeMessage:
        "Welcome to our support chat! Fill in your details below to start.",
      isActive: true,
    },
  });

  try {
    const user = await prisma.user.create({
      data: {
        companyId: company.id,
        name,
        email: normalizedEmail,
        passwordHash,
        role: Role.COMPANY_ADMIN,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyId: true,
      },
    });

    return sendJson(res, 201, {
      success: true,
      message: "Account created successfully.",
      user,
    });
  } catch (err) {
    await prisma.company.delete({ where: { id: company.id } }).catch(() => {});
    throw err;
  }
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = parsed.pathname;
  const method = (req.method || "GET").toUpperCase();

  try {
    if (method === "GET" && (pathname === "/api/auth/health" || pathname === "/health")) {
      const db = await checkDatabaseConnection();
      return sendJson(res, db.ok ? 200 : 503, {
        status: db.ok ? "ok" : "degraded",
        service: "auth-service",
        database: db.ok ? "connected" : "error",
        ...(db.error ? { error: db.error } : {}),
      });
    }

    if (method === "GET" && pathname === "/api/auth/session") {
      return await handleGetSession(req, res);
    }

    if (method === "GET" && pathname === "/api/auth/csrf") {
      return await handleGetCsrf(req, res);
    }

    if (method === "GET" && pathname === "/api/auth/providers") {
      return handleGetProviders(res);
    }

    if (method === "POST" && pathname === "/api/auth/callback/credentials") {
      return await handleCredentialsCallback(req, res);
    }

    if (method === "POST" && pathname === "/api/auth/signout") {
      return await handleSignout(req, res);
    }

    if (method === "POST" && pathname === "/api/auth/register") {
      return await handleRegister(req, res);
    }

    if (method === "POST" && pathname === "/api/auth/_log") {
      return sendJson(res, 200, { ok: true });
    }

    if (method === "GET" && pathname === "/api/auth/error") {
      const errorMsg = parsed.searchParams.get("error") || "AuthenticationError";
      res.writeHead(302, {
        Location: `/admin/login?error=${encodeURIComponent(errorMsg)}`,
      });
      res.end();
      return;
    }

    return sendJson(res, 404, {
      error: "Not Found",
      service: "auth-service",
      path: pathname,
    });
  } catch (err) {
    console.error("[auth-service] Error:", err);
    return sendJson(res, 500, {
      error: "Internal server error",
      service: "auth-service",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[auth-service] listening on http://${HOST}:${PORT}`);
  prisma.$connect().catch((err) => {
    console.error("[auth-service] Initial DB connect failed:", err);
  });
});

