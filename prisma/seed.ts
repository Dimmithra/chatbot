import { PrismaClient, Role, SessionStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL || "admin@example.com";
  const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD || "ChangeMe123!";
  const superAdminHash = await bcrypt.hash(superAdminPassword, 10);

  // 1. Create or update Super Admin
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

  // 2. Create Demo Company
  let company = await prisma.company.findFirst({
    where: { name: "Acme Corporation" },
  });

  if (!company) {
    company = await prisma.company.create({
      data: {
        name: "Acme Corporation",
        publicKey: "demo_pk_" + crypto.randomBytes(8).toString("hex"),
        allowedDomains: ["localhost", "127.0.0.1", "chat.yourdomain.com", "example.com"],
        themeColor: "#2563EB",
        logoUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=128&q=80",
        welcomeMessage: "Welcome to Acme Support! Fill in your details below to start.",
        contactInfo: "Email: support@acme.com | Phone: +1 (800) 555-0199 | Mon-Fri 9am-6pm EST",
        isActive: true,
      },
    });
    console.log(`✓ Demo Company created: ${company.name} (${company.publicKey})`);
  } else {
    console.log(`✓ Demo Company exists: ${company.name} (${company.publicKey})`);
  }

  // 3. Create Company Admin
  const companyAdminEmail = "admin@acme.com";
  const companyAdminHash = await bcrypt.hash("AcmePass123!", 10);

  const companyAdmin = await prisma.user.upsert({
    where: { email: companyAdminEmail },
    update: {
      companyId: company.id,
      passwordHash: companyAdminHash,
      role: Role.COMPANY_ADMIN,
    },
    create: {
      companyId: company.id,
      name: "Acme Admin",
      email: companyAdminEmail,
      passwordHash: companyAdminHash,
      role: Role.COMPANY_ADMIN,
    },
  });
  console.log(`✓ Company Admin: ${companyAdmin.email}`);

  // 4. Create 8 sample questions each with 2-3 answers
  const sampleFaqs = [
    {
      question: "What are your business hours?",
      category: "General",
      sortOrder: 1,
      answers: [
        "We are open Monday through Friday from 9:00 AM to 6:00 PM EST.",
        "Weekend emergency support is available via email at support@acme.com with a 4-hour response SLA.",
      ],
    },
    {
      question: "How do I reset my account password?",
      category: "Account",
      sortOrder: 2,
      answers: [
        "Click 'Forgot Password' on the sign-in page and enter your registered email address.",
        "You will receive a secure reset link within 2 minutes. Check your spam folder if it doesn't appear.",
        "For security, reset links expire after 30 minutes.",
      ],
    },
    {
      question: "What payment methods do you accept?",
      category: "Billing",
      sortOrder: 3,
      answers: [
        "We accept all major credit and debit cards including Visa, MasterCard, and American Express.",
        "PayPal and ACH/wire transfers are also supported for annual enterprise subscriptions.",
      ],
    },
    {
      question: "What is your refund policy?",
      category: "Billing",
      sortOrder: 4,
      answers: [
        "All paid plans include a 30-day no-questions-asked money-back guarantee.",
        "To request a refund, contact billing@acme.com with your order ID within 30 days of purchase.",
        "Refunds are processed back to your original payment method within 5–7 business days.",
      ],
    },
    {
      question: "Do you offer a free trial?",
      category: "Pricing",
      sortOrder: 5,
      answers: [
        "Yes! Every new account starts with a full-featured 14-day free trial.",
        "No credit card is required to begin your trial, and you can upgrade or cancel anytime.",
      ],
    },
    {
      question: "How can I track my order or shipment?",
      category: "Orders",
      sortOrder: 6,
      answers: [
        "Once your order ships, we email you a tracking number and direct carrier link.",
        "You can also view real-time shipping updates inside your Account Dashboard under 'Orders'.",
      ],
    },
    {
      question: "Is my data secure and GDPR compliant?",
      category: "Security",
      sortOrder: 7,
      answers: [
        "Yes, we are fully compliant with GDPR, CCPA, and SOC 2 Type II standards.",
        "All customer data is encrypted in transit using TLS 1.3 and at rest using AES-256 encryption.",
      ],
    },
    {
      question: "How do I embed this chatbot on WordPress?",
      category: "Integration",
      sortOrder: 8,
      answers: [
        "Go to Settings & Embed in the Admin Panel and copy your unique <script> tag.",
        "Install the WPCode plugin in WordPress and paste the script into the Footer section.",
        "Save changes and the chat button will immediately appear on your WordPress site!",
      ],
    },
  ];

  const createdFaqs = [];
  for (const item of sampleFaqs) {
    let faq = await prisma.faq.findFirst({
      where: { companyId: company.id, question: item.question },
      include: { answers: { orderBy: { sortOrder: "asc" } } },
    });

    if (!faq) {
      faq = await prisma.faq.create({
        data: {
          companyId: company.id,
          question: item.question,
          category: item.category,
          sortOrder: item.sortOrder,
          isActive: true,
          answers: {
            create: item.answers.map((ans, idx) => ({
              answer: ans,
              sortOrder: idx + 1,
            })),
          },
        },
        include: { answers: { orderBy: { sortOrder: "asc" } } },
      });
    }
    createdFaqs.push(faq);
  }
  console.log(`✓ ${createdFaqs.length} Sample FAQs with 2-3 answers ready`);

  // 5. Create 3 demo customers with sample chat history
  const existingCustomersCount = await prisma.customer.count({
    where: { companyId: company.id },
  });

  if (existingCustomersCount === 0 && createdFaqs.length >= 4) {
    const now = new Date();
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86400 * 1000);

    // Customer 1: Sarah Jenkins (2 sessions)
    const c1 = await prisma.customer.create({
      data: {
        companyId: company.id,
        name: "Sarah Jenkins",
        email: "sarah.jenkins@example.com",
        mobile: "+14155550123",
        firstSeenAt: daysAgo(3),
        lastSeenAt: hoursAgo(2),
        totalChats: 2,
      },
    });

    const s1 = await prisma.chatSession.create({
      data: {
        companyId: company.id,
        customerId: c1.id,
        startedAt: daysAgo(3),
        endedAt: new Date(daysAgo(3).getTime() + 4 * 60 * 1000),
        pageUrl: "https://acme.com/pricing",
        ipAddress: "192.168.1.10",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        status: SessionStatus.ENDED,
      },
    });

    await prisma.chatInteraction.create({
      data: {
        sessionId: s1.id,
        companyId: company.id,
        customerId: c1.id,
        faqId: createdFaqs[4].id,
        questionText: createdFaqs[4].question,
        answersSnapshot: createdFaqs[4].answers.map((a) => a.answer),
        helpful: true,
        createdAt: new Date(daysAgo(3).getTime() + 30 * 1000),
      },
    });

    const s2 = await prisma.chatSession.create({
      data: {
        companyId: company.id,
        customerId: c1.id,
        startedAt: hoursAgo(2),
        endedAt: new Date(hoursAgo(2).getTime() + 3 * 60 * 1000),
        pageUrl: "https://acme.com/checkout",
        ipAddress: "192.168.1.10",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        status: SessionStatus.ENDED,
      },
    });

    await prisma.chatInteraction.createMany({
      data: [
        {
          sessionId: s2.id,
          companyId: company.id,
          customerId: c1.id,
          faqId: createdFaqs[2].id,
          questionText: createdFaqs[2].question,
          answersSnapshot: createdFaqs[2].answers.map((a) => a.answer),
          helpful: true,
          createdAt: new Date(hoursAgo(2).getTime() + 20 * 1000),
        },
        {
          sessionId: s2.id,
          companyId: company.id,
          customerId: c1.id,
          faqId: createdFaqs[3].id,
          questionText: createdFaqs[3].question,
          answersSnapshot: createdFaqs[3].answers.map((a) => a.answer),
          helpful: false,
          createdAt: new Date(hoursAgo(2).getTime() + 90 * 1000),
        },
      ],
    });

    // Customer 2: Michael Chen
    const c2 = await prisma.customer.create({
      data: {
        companyId: company.id,
        name: "Michael Chen",
        email: "m.chen@techcorp.io",
        mobile: null,
        firstSeenAt: daysAgo(1),
        lastSeenAt: daysAgo(1),
        totalChats: 1,
      },
    });

    const s3 = await prisma.chatSession.create({
      data: {
        companyId: company.id,
        customerId: c2.id,
        startedAt: daysAgo(1),
        endedAt: new Date(daysAgo(1).getTime() + 5 * 60 * 1000),
        pageUrl: "https://acme.com/security",
        ipAddress: "10.0.0.42",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        status: SessionStatus.ENDED,
      },
    });

    await prisma.chatInteraction.create({
      data: {
        sessionId: s3.id,
        companyId: company.id,
        customerId: c2.id,
        faqId: createdFaqs[6].id,
        questionText: createdFaqs[6].question,
        answersSnapshot: createdFaqs[6].answers.map((a) => a.answer),
        helpful: true,
        createdAt: new Date(daysAgo(1).getTime() + 45 * 1000),
      },
    });

    // Customer 3: Priya Patel (today)
    const c3 = await prisma.customer.create({
      data: {
        companyId: company.id,
        name: "Priya Patel",
        email: null,
        mobile: "+919876543210",
        firstSeenAt: hoursAgo(1),
        lastSeenAt: hoursAgo(1),
        totalChats: 1,
      },
    });

    const s4 = await prisma.chatSession.create({
      data: {
        companyId: company.id,
        customerId: c3.id,
        startedAt: hoursAgo(1),
        pageUrl: "https://acme.com/docs/wordpress",
        ipAddress: "172.16.0.8",
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
        status: SessionStatus.ACTIVE,
      },
    });

    await prisma.chatInteraction.create({
      data: {
        sessionId: s4.id,
        companyId: company.id,
        customerId: c3.id,
        faqId: createdFaqs[7].id,
        questionText: createdFaqs[7].question,
        answersSnapshot: createdFaqs[7].answers.map((a) => a.answer),
        helpful: true,
        createdAt: new Date(hoursAgo(1).getTime() + 25 * 1000),
      },
    });

    console.log("✓ 3 Demo Customers with sample chat history created");
  }

  console.log("\nDatabase seeded successfully!");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
