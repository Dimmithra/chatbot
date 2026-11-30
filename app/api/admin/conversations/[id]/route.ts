import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerAuthSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, companyId } = session.user as any;
    const sessionId = params.id;

    const chatSession = await prisma.chatSession.findUnique({
      where: { id: sessionId },
      include: {
        customer: true,
        interactions: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!chatSession) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 }
      );
    }

    if (role !== Role.SUPER_ADMIN && chatSession.companyId !== companyId) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    return NextResponse.json({
      session: {
        id: chatSession.id,
        startedAt: chatSession.startedAt.toISOString(),
        endedAt: chatSession.endedAt ? chatSession.endedAt.toISOString() : null,
        status: chatSession.status,
        pageUrl: chatSession.pageUrl,
        ipAddress: chatSession.ipAddress,
        userAgent: chatSession.userAgent,
      },
      customer: {
        id: chatSession.customer.id,
        name: chatSession.customer.name,
        email: chatSession.customer.email,
        mobile: chatSession.customer.mobile,
      },
      interactions: chatSession.interactions.map((item) => ({
        id: item.id,
        questionText: item.questionText,
        answers: Array.isArray(item.answersSnapshot)
          ? (item.answersSnapshot as string[])
          : [],
        helpful: item.helpful,
        createdAt: item.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("Error fetching conversation detail:", err);
    return NextResponse.json(
      { error: "Failed to load conversation detail." },
      { status: 500 }
    );
  }
}

