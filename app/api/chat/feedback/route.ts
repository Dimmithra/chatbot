import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { feedbackSchema } from "@/lib/validators";
import { rateLimiter, getClientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimiter.check(`feedback_ip:${ip}`, 60, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }

    const body = await req.json();
    const parseResult = feedbackSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid feedback." },
        { status: 400 }
      );
    }

    const { interactionId, helpful } = parseResult.data;

    const existing = await prisma.chatInteraction.findUnique({
      where: { id: interactionId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Interaction not found." },
        { status: 404 }
      );
    }

    await prisma.chatInteraction.update({
      where: { id: interactionId },
      data: { helpful },
    });

    return NextResponse.json({ success: true, helpful });
  } catch (err) {
    console.error("Error saving feedback:", err);
    return NextResponse.json(
      { error: "Failed to save feedback." },
      { status: 500 }
    );
  }
}

