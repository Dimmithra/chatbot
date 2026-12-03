import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../lib/db";

async function main() {
  const prisma = await connectDB();
  console.log("Seeding database...");

  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL || "admin@example.com";
  const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD || "ChangeMe123!";
  const superAdminHash = await bcrypt.hash(superAdminPassword, 10);

  // Create or update Super Admin
  const superAdmin = await prisma.user.upsert({
    where: { email: superAdminEmail },
    update: {
      passwordHash: superAdminHash,
      role: Role.SUPER_ADMIN,
    },
    create: {
      name: "Super Administrator",
      email: superAdminEmail,
      passwordHash: superAdminHash,
      role: Role.SUPER_ADMIN,
    },
  });
  console.log(`✓ Super Admin: ${superAdmin.email}`);

  console.log("\nDatabase seeded successfully!");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await disconnectDB();
  });
