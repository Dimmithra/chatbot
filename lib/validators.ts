import { z } from "zod";

const mobileRegex = /^\+?\d{9,15}$/;

// --- Chat Widget Schemas ---
export const createSessionSchema = z
  .object({
    companyKey: z.string().min(1, "Company key is required"),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(50, "Name cannot exceed 50 characters"),
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address")
      .or(z.literal(""))
      .optional()
      .nullable(),
    mobile: z
      .string()
      .trim()
      .regex(
        mobileRegex,
        "Mobile must be 9-15 digits (optional leading +)"
      )
      .or(z.literal(""))
      .optional()
      .nullable(),
    pageUrl: z.string().optional().nullable(),
  })
  .refine(
    (data) =>
      Boolean(data.email && data.email.trim().length > 0) ||
      Boolean(data.mobile && data.mobile.trim().length > 0),
    {
      message: "Please provide at least an email address or a mobile number.",
      path: ["email"],
    }
  );

export const selectQuestionSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  faqId: z.string().min(1, "Question ID is required"),
});

export const feedbackSchema = z.object({
  interactionId: z.string().min(1, "Interaction ID is required"),
  helpful: z.boolean(),
});

export const endSessionSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
});

// --- Auth Schemas ---
export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const registerSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(100, "Company name cannot exceed 100 characters"),
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name cannot exceed 100 characters"),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password cannot exceed 100 characters"),
});

// --- Question (FAQ + Answers) Schemas ---
export const questionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Question must be at least 3 characters")
    .max(500, "Question cannot exceed 500 characters"),
  category: z
    .string()
    .trim()
    .min(1, "Category is required")
    .max(100)
    .default("General"),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  answers: z
    .array(
      z.object({
        answer: z
          .string()
          .trim()
          .min(1, "Answer text cannot be empty")
          .max(5000, "Answer is too long"),
        nextFaqId: z.string().optional().nullable(),
        nextQuestion: z.string().optional().nullable(),
      })
    )
    .min(2, "Every question must have at least 2 predefined answers"),
});

export const reorderQuestionsSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

// --- Company Settings Schema ---
export const companySettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(100),
  logoUrl: z
    .string()
    .refine(
      (val) => {
        if (!val) return true;
        if (val.startsWith("data:image/")) {
          return val.length <= 2_000_000;
        }
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Must be a valid image upload (Base64) or http(s) URL" }
    )
    .or(z.literal(""))
    .optional()
    .nullable(),
  themeColor: z
    .string()
    .regex(
      /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/,
      "Theme color must be a valid hex code (e.g. #2563EB)"
    ),
  welcomeMessage: z.string().trim().min(5, "Welcome message is required"),
  contactInfo: z.string().trim().max(500).optional().nullable(),
  allowedDomains: z
    .array(z.string().trim())
    .min(1, "At least one allowed domain must be specified"),
  dailyEmailEnabled: z.boolean().optional().default(false),
  reportEmail: z
    .string()
    .trim()
    .email("Report email must be a valid email address")
    .or(z.literal(""))
    .optional()
    .nullable(),
  dailyWhatsappEnabled: z.boolean().optional().default(false),
  reportWhatsapp: z
    .string()
    .trim()
    .regex(
      /^\+?\d{9,15}$/,
      "WhatsApp number must be 9-15 digits (optional leading +)"
    )
    .or(z.literal(""))
    .optional()
    .nullable(),
  reportIntervalHours: z.coerce
    .number()
    .int()
    .min(1, "Interval must be between 1 and 24 hours")
    .max(24, "Interval must be between 1 and 24 hours")
    .optional()
    .default(24),
});

// --- Super Admin Company Management Schema ---
export const createCompanySchema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters"),
  allowedDomains: z.array(z.string().trim()).default(["localhost"]),
  themeColor: z.string().default("#2563EB"),
  welcomeMessage: z
    .string()
    .default("Welcome to our support chat! Fill in your details below to start."),
  contactInfo: z.string().optional().nullable(),
  adminName: z.string().trim().min(2, "Admin name is required"),
  adminEmail: z.string().email("Valid admin email is required"),
  adminPassword: z.string().min(8, "Password must be at least 8 characters"),
});
