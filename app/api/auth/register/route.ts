import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { Role } from "@prisma/client";
import prisma from "@/lib/db";
import { registerSchema } from "@/lib/validators";
import { getClientIp, rateLimiter } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimiter.check(`register:${ip}`, 10, 60 * 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parseResult = registerSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error.errors[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { companyName, name, email, password } = parseResult.data;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 }
      );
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

    let user;
    try {
      user = await prisma.user.create({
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
    } catch (userErr) {
      await prisma.company.delete({ where: { id: company.id } }).catch(() => {});
      throw userErr;
    }

    return NextResponse.json(
      {
        success: true,
        message: "Account created successfully.",
        user,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Registration error:", err);
    return NextResponse.json(
      { error: "Failed to register account. Please try again." },
      { status: 500 }
    );
  }
}
