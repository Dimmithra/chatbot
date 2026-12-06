import { NextResponse } from "next/server";
import { checkDatabaseConnection } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await checkDatabaseConnection();

  return NextResponse.json(
    {
      status: db.ok ? "ok" : "degraded",
      service: "chatbot-backend",
      database: db.ok ? "connected" : "error",
      ...(db.error ? { error: db.error } : {}),
      timestamp: new Date().toISOString(),
    },
    { status: db.ok ? 200 : 503 }
  );
}

