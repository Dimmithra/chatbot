import type { IncomingMessage } from "node:http";
import { decode } from "next-auth/jwt";
import type { Role } from "@prisma/client";

export interface AuthUser {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
  companyId: string | null;
  companyName: string | null;
}

function getSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    "e405d4b47e45447ea875d9cfaecfc8a9fa67c9c22da2b7a9db720f182c68a4d2"
  );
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

export async function getAuthUser(
  req: IncomingMessage
): Promise<AuthUser | null> {
  const cookies = parseCookies(req);
  const token =
    cookies["next-auth.session-token"] ||
    cookies["__Secure-next-auth.session-token"];
  if (!token) return null;

  try {
    const decoded = await decode({ token, secret: getSecret() });
    if (!decoded || !decoded.id) return null;
    return {
      id: decoded.id as string,
      name: (decoded.name as string) || null,
      email: (decoded.email as string) || null,
      role: decoded.role as Role,
      companyId: (decoded.companyId as string) ?? null,
      companyName: (decoded.companyName as string) ?? null,
    };
  } catch {
    return null;
  }
}

