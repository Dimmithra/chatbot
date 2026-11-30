You are a senior full-stack engineer. Build a complete, production-ready,
multi-company FAQ chatbot system. Follow every requirement below. Generate all
files with full working code (no placeholders, no "TODO").

==================== 1. PROJECT OVERVIEW ====================
A multi-tenant chatbot platform.
- Each company has its own questions and answers (Q&A) stored in MySQL.
- Each company manages its Q&A from an admin panel.
- Each company embeds the chatbot into its WordPress website using a
  script tag or iframe URL.
- Before chatting, the customer MUST enter their name. The chat starts only
  after the name is submitted.

==================== 2. TECH STACK ====================
- Next.js 14+ (App Router) with TypeScript
- Tailwind CSS for styling
- MySQL 8 with Prisma ORM
- NextAuth (credentials provider) for admin login, bcrypt for password hashing
- Zod for validation
- Docker + Docker Compose (app + mysql)
- Single Next.js project containing: admin panel, chat API, widget pages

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
- All DB connection settings are read from environment variables only.
- Never hardcode credentials. Add `.env` to `.gitignore`.
- In Docker, DATABASE_URL must use the host name `db`
  (mysql://chatbot_user:chatbot_pass@db:3306/chatbot_db).
- Create a Prisma client singleton in `lib/prisma.ts`.

==================== 4. DATABASE (Prisma schema) ====================
Every company-owned table has `companyId`.

- Company: id, name, publicKey (unique, random), allowedDomains (JSON array),
  themeColor, logoUrl, welcomeMessage, fallbackMessage, contactInfo,
  isActive, createdAt
- User: id, companyId (nullable for super admin), name, email (unique),
  passwordHash, role (SUPER_ADMIN | COMPANY_ADMIN), createdAt
- Faq: id, companyId, question, answer (text), category, isActive,
  createdAt, updatedAt. Add FULLTEXT index on question.
- FaqKeyword: id, faqId, keyword (alternative phrases for the same question)
- ChatSession: id, companyId, customerName, startedAt, endedAt,
  pageUrl, userAgent
- ChatMessage: id, sessionId, sender (CUSTOMER | BOT), message (text),
  matchedFaqId (nullable), createdAt
- UnansweredQuestion: id, companyId, sessionId, text, count, status
  (OPEN | RESOLVED), createdAt

Include a seed script that creates: the super admin (from .env), one demo
company, and 10 sample Q&A.

==================== 5. CHAT UI (customer side) ====================
Route: `/widget/[companyKey]` (loaded inside an iframe).

Step 1 - Name screen:
- Show company logo, welcome message, and one input: "Enter your name".
- A "Start Chat" button. Validate: required, 2-50 characters, trimmed.
- On submit, call `POST /api/chat/session` with companyKey + customerName.
  The server creates a ChatSession and returns sessionId.
- Keep sessionId and customerName in sessionStorage (so refresh keeps the chat).

Step 2 - Chat screen:
- Header with company name/logo and a close button.
- First bot message: "Hi {customerName}! How can I help you today?"
- Message bubbles (customer right, bot left), timestamps, auto-scroll,
  typing indicator while waiting for the bot.
- Input box + Send button, Enter to send, disabled while sending.
- Quick-reply buttons for popular questions (top 5 active FAQs).
- If no answer is found, show the company's fallbackMessage and contactInfo.
- Fully responsive (mobile first), accessible (aria labels, keyboard support).
- Theme color comes from the company settings.
- An "End chat" option that clears the session.

Widget script: `public/widget.js`
- Reads `data-company-key` from its own script tag.
- Creates a floating round chat button at bottom-right.
- On click, opens a panel with an iframe pointing to
  `{APP_URL}/widget/{companyKey}`; click again to close.
- Full screen on mobile, 380x600 on desktop. Styles are isolated and must not
  break the host WordPress site.

Embed code:
<script src="https://chat.yourdomain.com/widget.js" data-company-key="PUBLIC_KEY" async></script>

==================== 6. BACKEND API ====================
- `POST /api/chat/session` : body {companyKey, customerName, pageUrl}
  -> creates session, returns {sessionId, welcomeMessage, quickReplies}
- `POST /api/chat/message` : body {sessionId, message}
  -> saves customer message, finds best answer, saves bot message, returns it
- `GET  /api/chat/history?sessionId=` : returns messages of that session
- Answer search logic:
  1. Normalize text (lowercase, trim, remove punctuation).
  2. Search only this company's active FAQs using MySQL FULLTEXT on question
     plus a match on faq_keywords.
  3. If the best score is above a threshold, return that answer.
  4. Otherwise return the fallback message and save the text in
     UnansweredQuestion (increase count if it already exists).
- Security:
  - Verify the request Origin/Referer against the company's allowedDomains.
  - Rate limit per IP and per session.
  - Validate all inputs with Zod. Sanitize output to prevent XSS.
  - Configure CORS and allow framing only for allowed domains
    (Content-Security-Policy frame-ancestors).
  - Never expose internal IDs or secrets to the widget.

==================== 7. ADMIN PANEL ====================
Route: `/admin` (protected by NextAuth, role-based).

Roles:
- SUPER_ADMIN: manage all companies and company admin users.
- COMPANY_ADMIN: manage only their own company data.

Pages:
1. Login page (email + password, show errors, logout button).
2. Dashboard: total chats, total messages, number of Q&A, unanswered count,
   top 5 asked questions, chats per day chart (last 30 days).
3. Q&A management: table with search, category filter, pagination; create,
   edit, delete, activate/deactivate; manage keywords per question;
   CSV import and export.
4. Unanswered questions: list with count; button "Add answer" that creates a
   Q&A from it and marks it RESOLVED.
5. Chat history: list sessions (customer name, date, message count), open a
   session to see the full conversation, filter by date and customer name.
6. Company settings: name, logo, theme color, welcome message, fallback
   message, contact info, allowed domains, live widget preview, and a
   copy-to-clipboard embed code.
7. (Super admin only) Companies list: create company, generate publicKey,
   activate/deactivate, create company admin accounts.

Every query and mutation must be scoped by the logged-in user's companyId.
A company admin must never access another company's data (enforce on the
server, not only in the UI). Use clean, professional UI with toast messages,
loading states, and confirm dialogs for delete.

==================== 8. DOCKER ====================
- Multi-stage `Dockerfile` using Next.js `output: "standalone"`, run as a
  non-root user.
- `docker-compose.yml` with services:
  - app (Next.js, port 3000, reads .env, depends_on db healthy)
  - db (mysql:8, named volume for data, healthcheck)
  - optional phpMyAdmin or Adminer (profile: dev)
- On container start run `prisma migrate deploy`, then the seed script once.
- `.dockerignore` file.
- Add a short note on putting Caddy or Nginx in front for HTTPS in production.

==================== 9. PROJECT STRUCTURE ====================
Show the full folder tree first, then output each file with its path:
app/(admin)/admin/..., app/widget/[companyKey]/page.tsx, app/api/...,
components/, lib/ (prisma.ts, auth.ts, search.ts, rateLimit.ts, validators.ts),
prisma/schema.prisma, prisma/seed.ts, public/widget.js,
Dockerfile, docker-compose.yml, .env.example, README.md

==================== 10. DELIVERABLES ====================
- All source code, complete and runnable.
- README.md with: setup steps, .env explanation, `docker compose up` command,
  how to create the first company, how to embed in WordPress
  (WPCode plugin or theme footer), and how to test.
- Short testing checklist: name screen validation, chat flow, unknown question
  goes to unanswered list, allowed domain check, company data isolation.

Coding rules: TypeScript strict mode, clean reusable components, error handling use npm 
on every API route, meaningful comments only where needed.