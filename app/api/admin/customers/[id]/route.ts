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
    const customerId = params.id;

    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        chatSessions: {
          orderBy: { startedAt: "desc" },
          include: {
            interactions: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    if (!customer) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    if (role !== Role.SUPER_ADMIN && customer.companyId !== companyId) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    return NextResponse.json({
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        mobile: customer.mobile,
        firstSeenAt: customer.firstSeenAt.toISOString(),
        lastSeenAt: customer.lastSeenAt.toISOString(),
        totalChats: customer.totalChats,
      },
      sessions: customer.chatSessions.map((s) => ({
        id: s.id,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt ? s.endedAt.toISOString() : null,
        pageUrl: s.pageUrl,
        status: s.status,
        interactions: s.interactions.map((item) => ({
          id: item.id,
          questionText: item.questionText,
          answers: Array.isArray(item.answersSnapshot)
            ? (item.answersSnapshot as string[])
            : [],
          helpful: item.helpful,
          createdAt: item.createdAt.toISOString(),
        })),
      })),
    });
  } catch (err) {
    console.error("Error loading customer detail:", err);
    return NextResponse.json(
      { error: "Failed to load customer detail." },
      { status: 500 }
    );
  }
}

