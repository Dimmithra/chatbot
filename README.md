# Multi-Company Button-Only FAQ Chatbot Platform

A production-ready, multi-tenant FAQ chatbot system built with **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS**, **MongoDB**, **Prisma ORM**, and **NextAuth**.

Customers submit a required contact form (Full Name + Email and/or Mobile) and then interact through a **button-only** guided Q&A experience where each selected question displays **2 or more predefined answers** sequentially, with Yes/No helpfulness feedback and full immutable history logging.

---

## 1. Key Features

- **Multi-Tenant Isolation**: Every company has isolated questions, answers, customers, sessions, interactions, and unique public embedding keys.
- **Step 1 Contact Form**: Validates Full Name (2–50 chars), Email, and Mobile (`+` + 9–15 digits). At least one of Email or Mobile is required. Returning customers (matching email or mobile within the same company) are automatically reused without duplication.
- **Step 2 Button-Only Chat (No Free-Text Input)**: Customers tap predefined question cards grouped by category. Each tapped question displays 2+ sequential bot answer bubbles (~600ms apart) followed by a "Was this helpful?" Yes/No prompt.
- **Immutable Interaction Snapshots**: Every selected question and its displayed answers are saved as text snapshots in `ChatInteraction`, so editing or deleting a FAQ later never alters past customer transcripts.
- **WordPress Embed Widget (`public/widget.js`)**: Isolated floating launcher button; 380×600px on desktop and full-screen on mobile.
- **Comprehensive Admin Panel**:
  - **Dashboard**: Total customers, total chats, total questions asked, helpfulness %, new customers today, top 5 selected questions, 30-day chart, recent customers.
  - **Customers & Customer Detail (`/admin/customers/[id]`)**: Search, date filter, CSV export, and full expandable session timeline per customer.
  - **Conversations (`/admin/conversations/[id]`)**: Session list with duration, question count, status, and chat-style transcript.
  - **Q&A Log (`/admin/qa-log`)**: Filterable log of every interaction with CSV export.
  - **Questions Management (`/admin/questions`)**: Full CRUD with dynamic answers list (enforces minimum 2 answers), reordering, and active/inactive toggle.
  - **Company Settings & Companies (Super Admin)**: Theme color, logo, welcome message, contact info, allowed domains, live widget preview, and copy-to-clipboard embed code.

---

## 2. Project Structure

```text
chatbot/
├── app/
│   ├── admin/
│   │   ├── companies/page.tsx          # Super Admin: Provision companies
│   │   ├── conversations/
│   │   │   ├── [id]/page.tsx           # Session transcript view
│   │   │   └── page.tsx                # Conversations list
│   │   ├── customers/
│   │   │   ├── [id]/page.tsx           # Customer profile & session timeline
│   │   │   └── page.tsx                # Customers table & CSV export
│   │   ├── login/page.tsx              # Admin sign-in
│   │   ├── qa-log/page.tsx             # All Q&A interactions log & CSV export
│   │   ├── questions/page.tsx          # Questions & 2+ answers CRUD + reorder
│   │   ├── settings/page.tsx           # Branding, domains, live preview, embed
│   │   ├── layout.tsx                  # Admin layout with NextAuth shell
│   │   └── page.tsx                    # Analytics dashboard
│   ├── api/
│   │   ├── admin/                      # Scoped admin endpoints
│   │   ├── auth/[...nextauth]/route.ts # NextAuth Credentials provider
│   │   └── chat/                       # Public widget endpoints (company, session, questions, select, feedback, end, history)
│   ├── widget/[companyKey]/page.tsx    # Customer widget (Contact Form + Button-Only Chat)
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── AdminShell.tsx
│   ├── AuthProvider.tsx
│   ├── ContactForm.tsx
│   ├── DataTable.tsx
│   ├── MessageBubble.tsx
│   ├── QuestionList.tsx
│   ├── StatCard.tsx
│   ├── Toast.tsx
│   └── Transcript.tsx
├── lib/
│   ├── auth.ts
│   ├── csv.ts
│   ├── db.ts
│   ├── rateLimit.ts
│   ├── security.ts
│   └── validators.ts
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── public/
│   └── widget.js
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── docker-entrypoint.sh
└── README.md
```

---

## 3. Quick Start

### Docker Compose
```bash
docker compose up --build -d
# Optional Mongo Express on port 8081:
docker compose --profile dev up -d
```

### Local Development
```bash
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Default credentials:
- **Super Admin**: `admin@example.com` / `ChangeMe123!`
- **Demo Company Admin (Acme Corporation)**: `admin@acme.com` / `AcmePass123!`

---

## 4. WordPress Embedding

Paste into WordPress via **WPCode** (Header & Footer > Footer) or your theme's `footer.php` before `</body>`:

```html
<script
  src="https://chat.yourdomain.com/widget.js"
  data-company-key="YOUR_COMPANY_PUBLIC_KEY"
  async>
</script>
```

For production HTTPS, place **Caddy** or **Nginx** in front of port `3000` to terminate TLS.

---

## 5. Testing Checklist

- [x] **Contact Form Validation**: Name (2–50 chars) required; valid email or mobile (9–15 digits, optional leading `+`) required; inline errors shown for invalid inputs.
- [x] **Button-Only Chat**: No free-text input or send button exists in `/widget/[companyKey]`.
- [x] **Sequential Multi-Answer Delivery**: Selecting any question displays a typing indicator and renders 2+ bot answer bubbles sequentially (~600ms delay), followed by Yes/No feedback.
- [x] **Persistence & Returning Customers**: Customer, `ChatSession`, and `ChatInteraction` rows are saved. Submitting the same email or mobile for the same company reuses the existing `Customer` and increments `totalChats`.
- [x] **Immutable History Snapshots**: Editing or deleting a FAQ in `/admin/questions` does not alter old `ChatInteraction` transcripts.
- [x] **Admin Customer & Transcript Views**: `/admin/customers/[id]` and `/admin/conversations/[id]` display full customer details, timestamps, answers, and Yes/No feedback.
- [x] **Multi-Tenant Isolation**: Company admins can only query/mutate their own `companyId` data.
- [x] **CSV Exports**: `/api/admin/customers/export` and `/api/admin/qa-log/export` download valid RFC 4180 CSVs.
