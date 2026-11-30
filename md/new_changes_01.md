You are a senior full-stack engineer and UI designer. Build a complete,
production-ready, multi-company FAQ chatbot system. Follow every requirement
below. Generate all files with full working code (no placeholders, no "TODO").

==================== 1. PROJECT OVERVIEW ====================
A multi-tenant chatbot platform.
- Each company has its own predefined questions and answers in MySQL.
- Each company manages them from an admin panel.
- Each company embeds the chatbot into its WordPress website using a
  script tag or iframe URL.
- Before chatting, the customer MUST fill a contact form (name, email,
  mobile number). The chat starts only after the form is submitted.
- The chat is BUTTON-ONLY. The customer can NOT type messages. They only
  select predefined questions. For every selected question the bot shows
  2 or more predefined answers.
- EVERYTHING is saved: customer details, every selected question, every
  answer shown, timestamps and feedback.
- The admin can view all customers, their details, and all the questions and
  answers of each customer.

==================== 2. TECH STACK ====================
- Next.js 14+ (App Router) with TypeScript
- Tailwind CSS (+ shadcn/ui or similar clean component set)
- MySQL 8 with Prisma ORM
- NextAuth (credentials provider) for admin login, bcrypt for passwords
- Zod for validation
- Docker + Docker Compose (app + mysql)
- Single Next.js project: admin panel, chat API, widget pages

==================== 3. ENVIRONMENT (.env) ====================
Create `.env.example` and `.env` with:

DATABASE_URL="mysql://chatbot_user:chatbot_pass@localhost:3306/chatbot_db"
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=chatbot_db
MYSQL_USER=chatbot_user
MYSQL_PASSWORD=chatbot_pass
MYSQL_ROOT_PASSWORD=root_pass
NEXTAUTH_SECRET=change-this-to-a-long-random-string
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=ChangeMe123!

Rules:
- All DB connection settings come from environment variables only.
- Never hardcode credentials. Add `.env` to `.gitignore`.
- In Docker, DATABASE_URL uses the host name `db`
  (mysql://chatbot_user:chatbot_pass@db:3306/chatbot_db).
- Create a Prisma client singleton in `lib/prisma.ts`.

==================== 4. DATABASE (Prisma schema) ====================
Every company-owned table has `companyId`. Add indexes on companyId,
sessionId, customerId and createdAt.

- Company: id, name, publicKey (unique, random), allowedDomains (JSON array),
  themeColor, logoUrl, welcomeMessage, contactInfo, isActive, createdAt
- User: id, companyId (nullable for super admin), name, email (unique),
  passwordHash, role (SUPER_ADMIN | COMPANY_ADMIN), createdAt
- Faq (predefined question): id, companyId, question, category, sortOrder,
  isActive, createdAt, updatedAt
- FaqAnswer: id, faqId, answer (text), sortOrder, createdAt
  Rule: every Faq must have at least 2 answers (enforce in API and admin form).
- Customer: id, companyId, name, email (nullable), mobile (nullable),
  firstSeenAt, lastSeenAt, totalChats.
  If the same email or mobile comes back for the same company, reuse the
  existing Customer and add a new ChatSession (do not create duplicates).
- ChatSession: id, companyId, customerId, startedAt, endedAt, pageUrl,
  ipAddress, userAgent, status (ACTIVE | ENDED)
- ChatInteraction (one row per selected question): id, sessionId, companyId,
  customerId, faqId (nullable, set null if the FAQ is later deleted),
  questionText (SNAPSHOT of the question at that time),
  answersSnapshot (JSON array of the answer texts shown, in order),
  helpful (nullable boolean, from Yes/No feedback), createdAt
  IMPORTANT: save the question and answers as text snapshots so that editing
  or deleting a FAQ later NEVER changes or breaks old chat history.

Seed script: super admin (from .env), one demo company, 8 sample questions
each with 2-3 answers, and 3 demo customers with sample chat history.

==================== 5. CHAT UI (customer side) ====================
Route: `/widget/[companyKey]` (inside an iframe).

Step 1 - Contact form:
- Company logo, welcome message, fields: Full name, Email, Mobile number.
- Validation: name required (2-50 chars, trimmed); email valid format;
  mobile digits only (leading + allowed), 9-15 digits; at least ONE of email
  or mobile is required (both allowed). Clear inline errors.
- "Start Chat" button calls `POST /api/chat/session`. The server saves/updates
  the Customer, creates the ChatSession, and returns sessionId.
- Keep sessionId and name in sessionStorage so a refresh keeps the chat.

Step 2 - Chat (NO text input, NO send button):
- Header with company name/logo and close button.
- First bot message: "Hi {name}! Please choose a question below."
- Show active questions as tappable buttons/cards (grouped by category).
- When a question is tapped:
  1. Show it as a customer bubble.
  2. Show a typing indicator.
  3. Show ALL its answers as separate bot bubbles, one by one with a ~600 ms
     delay (2 or more answers).
  4. The server saves a ChatInteraction row (question + answers snapshot).
  5. Show "Was this helpful?" Yes / No (saved to the interaction), then show
     the question list again (asked ones marked but still tappable).
- "Back to main questions" and "End chat" buttons (End chat sets endedAt).
- Show the company contactInfo after a "No" feedback and in the footer.
- Responsive (mobile first), accessible (aria labels, keyboard support).

Widget script `public/widget.js`:
- Reads `data-company-key` from its script tag.
- Floating round button bottom-right; click opens a panel with an iframe to
  `{APP_URL}/widget/{companyKey}`; click again closes.
- Full screen on mobile, 380x600 on desktop. Isolated styles that never break
  the host WordPress site.

Embed code:
<script src="https://chat.yourdomain.com/widget.js" data-company-key="PUBLIC_KEY" async></script>

==================== 6. BACKEND API ====================
Public (widget) endpoints:
- `POST /api/chat/session` : {companyKey, name, email, mobile, pageUrl}
  -> upsert Customer, create ChatSession, return {sessionId, welcomeMessage,
  questions[]}
- `GET  /api/chat/questions?sessionId=`
- `POST /api/chat/select` : {sessionId, faqId}
  -> verify the FAQ belongs to the session's company, save ChatInteraction
  with snapshots, return {question, answers[], interactionId}
- `POST /api/chat/feedback` : {interactionId, helpful}
- `POST /api/chat/end` : {sessionId}
- `GET  /api/chat/history?sessionId=`
- NO free-text message endpoint. Reject any arbitrary text.

Admin endpoints (all require auth and are scoped by the user's companyId):
- Customers: list (search, date filter, pagination), detail, CSV export
- Conversations: list sessions, session detail (all interactions in order)
- Interactions: list all question/answer records (search, filter by
  customer, question, date, helpful yes/no), CSV export
- Questions: full CRUD with answers, reorder, activate/deactivate
- Company settings and (super admin) companies/users management

Security:
- Check request Origin/Referer against the company's allowedDomains.
- Rate limit per IP and per session.
- Validate all inputs with Zod; escape output to prevent XSS.
- CORS and CSP `frame-ancestors` only for allowed domains.
- Admin routes protected by NextAuth middleware and role checks.
- A company admin can never read another company's customers or chats
  (enforce in every server query).

==================== 7. ADMIN PANEL ====================
Route: `/admin`. Roles: SUPER_ADMIN (all companies) and COMPANY_ADMIN (own
company only).

Pages:
1. Login (email + password, errors, logout).
2. Dashboard: total customers, total chats, total questions asked, helpful
   percentage, new customers today, most selected questions (top 5), chats per
   day chart (30 days), recent customers table.
3. Customers: table with name, email, mobile, first chat date, last chat
   date, total chats, total questions asked. Search by name/email/mobile, date
   filter, pagination, CSV export.
4. Customer detail page: profile card (name, email, mobile, first/last seen,
   page URL) and a timeline of ALL their chat sessions. Each session expands
   to show every question the customer selected, the answers they received,
   the time, and their Yes/No feedback, shown as a chat-style transcript.
5. Conversations: list of all chat sessions (customer, date, duration, number
   of questions, status). Click a row to open the full transcript.
6. Questions & answers log: one table of every question selected by any
   customer, with the answers shown, customer name, date and helpful status.
   Filters: customer, question, date range, helpful yes/no. CSV export.
7. Questions management: create, edit, delete, reorder, activate/deactivate.
   Form has question, category and a dynamic list of answers (add, remove,
   reorder). Block saving with fewer than 2 answers.
8. Company settings: name, logo, theme color, welcome message, contact info,
   allowed domains, live widget preview, copy-to-clipboard embed code.
9. (Super admin) Companies: create company, generate publicKey,
   activate/deactivate, create company admin accounts.

Use toast messages, loading skeletons, empty states, and confirm dialogs.

==================== 8. DOCKER ====================
- Multi-stage `Dockerfile` using Next.js `output: "standalone"`, non-root user.
- `docker-compose.yml`: app (port 3000, reads .env, depends_on db healthy),
  db (mysql:8, named volume, healthcheck), optional Adminer (profile: dev).
- On start run `prisma migrate deploy`, then the seed script once.
- `.dockerignore`. Add a note about Caddy or Nginx for HTTPS in production.

==================== 9. PROJECT STRUCTURE ====================
Show the full folder tree first, then each file with its path:
app/(admin)/admin/(dashboard, customers, customers/[id], conversations,
conversations/[id], qa-log, questions, settings, companies),
app/widget/[companyKey]/page.tsx, app/api/...,
components/ (ContactForm, QuestionList, MessageBubble, TypingIndicator,
Transcript, DataTable, StatCard), lib/ (prisma.ts, auth.ts, rateLimit.ts,
validators.ts, csv.ts), prisma/schema.prisma, prisma/seed.ts,
public/widget.js, Dockerfile, docker-compose.yml, .env.example, README.md

==================== 10. DELIVERABLES ====================
- All source code, complete and runnable.
- README.md: setup, .env explanation, `docker compose up`, creating the first
  company and questions, embedding in WordPress (WPCode plugin or theme
  footer), and testing.
- Testing checklist: form validation, customer cannot type, selecting a
  question shows 2+ answers, customer and interaction rows are saved,
  returning customer is not duplicated, editing a FAQ does not change old
  history, admin sees the customer with the full transcript, company data
  isolation, CSV exports work.

==================== 11. DESIGN DIRECTION ====================
Chat widget:
- Modern, friendly look: rounded corners (16-20px), soft shadows, company
  theme color for the header, buttons and customer bubbles.
- Bot bubbles light gray, customer bubbles in the theme color.
- Question buttons as pill chips or soft cards with hover and tap effects.
- Smooth animations: panel slide-up, fade-in bubbles, 3-dot typing indicator.
- Clean contact form with floating labels and inline error text.
- Support light mode, readable font (Inter), good contrast.

Admin panel:
- Left sidebar navigation, top bar with company name and user menu.
- Stat cards, clean data tables with sticky header, search and filters.
- Chat-style transcript view with timestamps and helpful badges.
- Neutral color palette plus the brand color, consistent spacing, responsive
  down to tablet.

Coding rules: TypeScript strict mode, reusable components, error handling on
every API route, meaningful comments only where needed.