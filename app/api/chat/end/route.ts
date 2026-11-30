import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { endSessionSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    let body: any = null;
    try {
      const rawText = await req.text();
      body = rawText ? JSON.parse(rawText) : null;
    } catch {
      body = null;
    }

    const parseResult = endSessionSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Session ID is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.chatSession.findUnique({
      where: { id: parseResult.data.sessionId },
      select: { id: true, status: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (existing.status !== "ENDED") {
      await prisma.chatSession.update({
        where: { id: existing.id },
        data: {
          endedAt: new Date(),
          status: "ENDED",
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: "Chat ended and saved.",
    });
  } catch (err) {
    console.error("Error ending chat session:", err);
    return NextResponse.json(
      { error: "Failed to end chat session." },
      { status: 500 }
    );
  }
}
