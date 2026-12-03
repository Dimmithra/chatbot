import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getServerAuthSession } from "@/lib/auth";
import { createCompanySchema } from "@/lib/validators";
import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user || (session.user as any).role !== Role.SUPER_ADMIN) {
      return NextResponse.json({ error: "Access denied. Super Admin only." }, { status: 403 });
    }

    const companies = await prisma.company.findMany({
      include: {
        users: {
          select: { id: true, name: true, email: true, role: true },
        },
        _count: {
          select: {
            faqs: true,
            chatSessions: true,
            customers: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      companies: companies.map((c) => ({
        id: c.id,
        name: c.name,
        publicKey: c.publicKey,
        allowedDomains: c.allowedDomains,
        themeColor: c.themeColor,
        logoUrl: c.logoUrl,
        welcomeMessage: c.welcomeMessage,
        isActive: c.isActive,
        createdAt: c.createdAt.toISOString(),
        users: c.users,
        stats: {
          faqCount: c._count.faqs,
          sessionCount: c._count.chatSessions,
          customerCount: c._count.customers,
        },
      })),
    });
  } catch (err: any) {
    console.error("Super admin companies fetch error:", err);
    return NextResponse.json(
      { error: "Failed to load companies." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerAuthSession();
    if (!session || !session.user || (session.user as any).role !== Role.SUPER_ADMIN) {
      return NextResponse.json({ error: "Access denied. Super Admin only." }, { status: 403 });
    }

    const body = await req.json();
    const parseResult = createCompanySchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Validation failed." },
        { status: 400 }
      );
    }

    const {
      name,
      allowedDomains,
      themeColor,
      welcomeMessage,
      contactInfo,
      adminName,
      adminEmail,
      adminPassword,
    } = parseResult.data;

    // Check if admin email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: adminEmail.toLowerCase().trim() },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "A user with this email address already exists." },
        { status: 400 }
      );
    }

    const generatedPublicKey = "pk_" + crypto.randomBytes(12).toString("hex");
    const passwordHash = await bcrypt.hash(adminPassword, 10);

    const company = await prisma.company.create({
      data: {
        name,
        publicKey: generatedPublicKey,
        allowedDomains,
        themeColor: themeColor || "#2563EB",
        welcomeMessage,
        contactInfo: contactInfo || null,
        isActive: true,
      },
    });

    let user;
    try {
      user = await prisma.user.create({
        data: {
          companyId: company.id,
          name: adminName,
          email: adminEmail.toLowerCase().trim(),
          passwordHash,
          role: Role.COMPANY_ADMIN,
        },
      });
    } catch (userErr) {
      await prisma.company.delete({ where: { id: company.id } }).catch(() => {});
      throw userErr;
    }

    const result = { company, user };

    return NextResponse.json({
      success: true,
      message: `Company '${result.company.name}' and admin user '${result.user.email}' created successfully.`,
      company: result.company,
    });
  } catch (err: any) {
    console.error("Error creating company:", err);
    return NextResponse.json(
      { error: "Failed to create company." },
      { status: 500 }
    );
  }
}

