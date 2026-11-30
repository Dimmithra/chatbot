import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getServerAuthSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user || (session.user as any).role !== Role.SUPER_ADMIN) {
      return NextResponse.json({ error: "Access denied. Super Admin only." }, { status: 403 });
    }

    const companyId = params.id;
    const body = await req.json();

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...(typeof body.isActive === "boolean" && { isActive: body.isActive }),
        ...(body.name && { name: body.name }),
        ...(body.themeColor && { themeColor: body.themeColor }),
      },
    });

    return NextResponse.json({
      success: true,
      company: updated,
    });
  } catch (err: any) {
    console.error("Error updating company:", err);
    return NextResponse.json(
      { error: "Failed to update company." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user || (session.user as any).role !== Role.SUPER_ADMIN) {
      return NextResponse.json({ error: "Access denied. Super Admin only." }, { status: 403 });
    }

    const companyId = params.id;

    await prisma.company.delete({
      where: { id: companyId },
    });

    return NextResponse.json({
      success: true,
      message: "Company and all associated data deleted successfully.",
    });
  } catch (err: any) {
    console.error("Error deleting company:", err);
    return NextResponse.json(
      { error: "Failed to delete company." },
      { status: 500 }
    );
  }
}

