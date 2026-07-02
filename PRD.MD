## Product Requirements Document (PRD)

### Invoizmo — Invoice Generator Web App

**Version:** 1.0  
**Date:** June 27, 2026  
**Status:** Draft for build

---

### 1. Overview

#### 1.1 Product Summary

Invoizmo is a web-based invoice generator that lets freelancers and small business owners create, customize, and manage professional invoices in minutes. Users sign up with email, pick an invoice template, customize it to their brand, and generate downloadable invoices — with drafts, published, and archived states tracked on a dashboard.

#### 1.2 Brand


| Attribute     | Value                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| Brand name    | **Invoizmo**                                                                         |
| Primary color | **Purple** (e.g. `#7C3AED` / Violet-600 as base; define full scale in design system) |
| Tone          | Clean, professional, lightweight — built for solo operators and small teams          |


#### 1.3 Goals

- Let a non-technical user go from signup → first downloaded invoice in under 5 minutes
- Support recurring invoice creation with minimal repeated data entry
- Offer enough customization (font, color, signature, currency, tax) that invoices feel branded, not generic
- Monetize via a freemium model (Free Forever vs. paid plan)

#### 1.4 Non-Goals (v1)

- No payment collection / "pay this invoice" links for end-clients (future consideration)
- No multi-user team/organization accounts (single-owner accounts only in v1)
- No Google OAuth — **email/password only**, per spec
- No mobile native app (responsive web only)

---

### 2. Target Users


| Persona                    | Description                                                | Key need                                                            |
| -------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| Freelancer                 | Designer, developer, consultant invoicing clients directly | Fast invoice creation, professional look                            |
| Small business owner       | Runs a small shop/service business                         | Recurring invoices, tax handling, currency support                  |
| Agency/small team operator | Sends multiple invoices/month                              | Dashboard organization (draft/published/archived), history tracking |


---

### 3. Information Architecture

Based on the provided site map:

```
Invoizmo
├── Public Pages
│   ├── Home
│   │   ├── Header
│   │   └── Hero
│   ├── About
│   ├── Contact Us
│   ├── Privacy Policy
│   └── Pricing
│       └── Pricing Table (with Title)
│           ├── Free Forever
│           └── $6 Plan
│
└── App (Authenticated)
    ├── Login / Signup (email-based only)
    ├── Dashboard
    │   ├── Recent Invoices (Status: Draft | Published | Archived)
    │   ├── Trash (30-day recovery window)
    │   └── Create Button → Invoice Template Selection
    └── Invoice Template Selection
        └── Customization
            ├── Invoice Font
            ├── Invoice Color Scheme
            ├── Signature (font-based or canvas-drawn)
            ├── Editable Amount
            ├── Currency (all countries supported)
            ├── Tax Percentage
            ├── Download Button
            └── Auto-incrementing Invoice Number (based on history)
```

---

### 4. Functional Requirements

#### 4.1 Authentication

- **Email + password only** — no third-party OAuth in v1 (deviates from blueprint's Google OAuth option; that module is simply not mounted)
- Standard flows: Register, Login, Logout, Forgot Password / Reset Password, Email verification (recommended, can be soft-launched as non-blocking)
- JWT access token (15 min) returned in response body; refresh token (7 days) in `HttpOnly; Secure; SameSite=Strict` cookie, with rotation
- Account lockout after 5 failed login attempts (15 min lock)
- Passwords hashed with bcrypt (cost ≥ 10)

#### 4.2 Public Pages


| Page               | Key elements                                                                   |
| ------------------ | ------------------------------------------------------------------------------ |
| **Home**           | Header (nav, logo, login/signup CTA), Hero (value prop, primary CTA to signup) |
| **About**          | Brand story / product mission                                                  |
| **Contact Us**     | Contact form (name, email, message) → emails support inbox                     |
| **Privacy Policy** | Static legal content                                                           |
| **Pricing**        | Pricing Table with Title, showing two tiers: **Free Forever** and **$6 Plan**  |


##### Pricing Tiers (initial definition — confirm before build)


| Feature                                         | Free Forever     | $6 Plan          |
| ----------------------------------------------- | ---------------- | ---------------- |
| Invoices/month                                  | Limited (e.g. 5) | Unlimited        |
| Templates                                       | Basic (1–2)      | All templates    |
| Customization (font, color, signature)          | Limited          | Full             |
| Branding on invoice (e.g. "Made with Invoizmo") | Yes              | No (white-label) |
| Invoice history / archive                       | 30 days          | Unlimited        |
| Currency support                                | All countries    | All countries    |


> **Note:** Exact feature gating per tier should be validated with stakeholders before backend entitlement logic is built — this table is a starting placeholder based on the $6/Free split shown in the mind map.

#### 4.3 Dashboard (Authenticated Home)

- **Recent Invoices list** — each invoice shows status: `Draft`, `Published`, `Archived`
- **Trash** — soft-deleted invoices recoverable for 30 days, then permanently purged (TTL-based cleanup)
- **Create button** — primary CTA, opens Invoice Template Selection flow

#### 4.4 Invoice Creation Flow

1. **Template Selection** — user picks from a gallery of invoice templates
2. **Customization screen**, with the following editable fields:
  - **Invoice font** — selectable from a curated font list
  - **Invoice color scheme** — selectable palette (or custom color picker)
  - **Signature** — two modes:
    - Font-based: type name, rendered in a script font
    - Drawn: canvas-based freehand signature, saved as an image/SVG
  - **Amount** — line items with quantity/rate, auto-calculated subtotal
  - **Currency** — dropdown supporting all ISO 4217 currencies/countries, with correct symbol formatting
  - **Tax percentage** — single configurable tax rate applied to subtotal (consider supporting multiple tax lines in a later version)
  - **Invoice number** — auto-incremented based on the user's invoice history (e.g. `INV-0001`, `INV-0002`); editable override allowed
3. **Download button** — exports the finished invoice as a PDF
4. Invoice saves as `Draft` by default; user can mark as `Published` once sent/finalized

#### 4.5 Invoice Status Lifecycle

```
Draft → Published → Archived
   ↓         ↓           ↓
        Trash (30-day recovery) → Permanently Deleted
```

#### 4.6 Currency & Tax Handling

- Store all monetary amounts in the **smallest currency unit** (e.g. cents/paise) to avoid float errors, per blueprint convention
- Currency list should cover all standard ISO country currencies with proper locale-aware formatting (symbol placement, decimal separators)
- Tax percentage stored as a decimal (e.g. `0.18` for 18%) and applied at invoice generation/PDF render time, not just display time

---

### 5. Tech Stack


| Layer                                                        | Choice                                                                                                            | Notes                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend framework                                           | **Next.js (React)**                                                                                               | App Router recommended; SSR for public pages (Home, Pricing, About) for SEO; CSR for authenticated dashboard                             |
| Backend                                                      | **Node.js + Express**                                                                                             | REST API, `/api/v1/` prefix                                                                                                              |
| Language                                                     | **TypeScript**                                                                                                    | Strict mode, both frontend and backend                                                                                                   |
| Database                                                     | **MongoDB (Atlas)**                                                                                               | Via Mongoose ODM                                                                                                                         |
| Auth                                                         | **Email/password (JWT)**                                                                                          | No OAuth in v1                                                                                                                           |
| Validation                                                   | **Zod**                                                                                                           | Env vars, request bodies, forms                                                                                                          |
| PDF generation                                               | TBD — needs verification (e.g. a maintained PDF rendering library compatible with custom fonts/canvas signatures) | **Search for current best-supported option at build time** — do not assume a specific package without checking latest maintenance status |
| Signature canvas                                             | TBD — canvas-drawing React library                                                                                | Verify latest maintained option at build time                                                                                            |
| File storage (signature images, if not stored as SVG/base64) | Optional cloud storage (e.g. S3-compatible)                                                                       | Only if signature images are stored outside MongoDB                                                                                      |
| Deploy: Frontend                                             | Vercel                                                                                                            | Natural fit for Next.js                                                                                                                  |
| Deploy: Backend                                              | Render / Railway                                                                                                  |                                                                                                                                          |
| Deploy: DB                                                   | MongoDB Atlas                                                                                                     | IP allowlist required                                                                                                                    |


> ⚠️ **Per the Version Safety Rule in your blueprint**: no package versions are specified here. At implementation time, web-search each dependency (PDF generation library, canvas-signature library, currency-formatting library, etc.) for latest stable + security advisories, and confirm with `npm show <package> version` before writing `package.json`.

#### 5.1 Brand/Design System Note

- Primary brand color: **purple**. Recommend defining a full Tailwind-compatible purple scale (50–900) plus 1–2 accent colors (e.g. a neutral/gray scale + one success/error color for status badges like Draft/Published/Archived).
- Status badges should be color-coded: e.g. Draft (gray/amber), Published (purple/brand or green), Archived (muted gray).

---

### 6. Data Model (High-Level)

#### User

```
- _id
- email (unique)
- passwordHash
- name
- plan: "free" | "paid"
- invoiceCounter (for auto-increment, scoped per user)
- isDeleted, createdAt, updatedAt
```

#### Invoice

```
- _id
- userId (ref User)
- invoiceNumber (string, auto-incremented per user)
- status: "draft" | "published" | "archived"
- templateId
- customization: {
    font, colorScheme,
    signature: { type: "text" | "drawn", value: string }
  }
- client: { name, email, address }
- lineItems: [{ description, quantity, rate }]
- currency: string (ISO code)
- taxPercentage: number
- subtotal, taxAmount, total (stored in smallest currency unit)
- isDeleted, deletedAt (for trash/30-day recovery)
- createdAt, updatedAt
```

#### ContactSubmission (for Contact Us page)

```
- _id, name, email, message, createdAt
```

---

### 7. API Surface (High-Level — to be fully documented per blueprint's API standard)


| Method | Endpoint                        | Purpose                                      |
| ------ | ------------------------------- | -------------------------------------------- |
| POST   | `/api/v1/auth/register`         | Create account                               |
| POST   | `/api/v1/auth/login`            | Login, returns access token + refresh cookie |
| POST   | `/api/v1/auth/refresh`          | Rotate refresh token, issue new access token |
| POST   | `/api/v1/auth/logout`           | Clear refresh cookie + revoke                |
| POST   | `/api/v1/auth/forgot-password`  | Trigger reset email                          |
| POST   | `/api/v1/auth/reset-password`   | Set new password                             |
| GET    | `/api/v1/users/me`              | Current user profile                         |
| GET    | `/api/v1/invoices`              | List invoices (paginated, filter by status)  |
| POST   | `/api/v1/invoices`              | Create invoice (draft)                       |
| GET    | `/api/v1/invoices/:id`          | Get single invoice                           |
| PATCH  | `/api/v1/invoices/:id`          | Update invoice (customization, status, etc.) |
| DELETE | `/api/v1/invoices/:id`          | Soft-delete → Trash                          |
| POST   | `/api/v1/invoices/:id/restore`  | Restore from Trash                           |
| GET    | `/api/v1/invoices/:id/download` | Generate & return PDF                        |
| POST   | `/api/v1/contact`               | Submit contact form                          |
| GET    | `/health`, `/ready`             | Liveness/readiness                           |


Every endpoint should follow the blueprint's standard `{ success, data }` / `{ success: false, error: { code, message, fields? } }` response shape, with full documentation (auth requirements, request/response examples, error cases) per Section 5 of the blueprint.

---

### 8. Security Requirements

Inherit the full **Backend Security Checklist** and **Frontend Security Checklist** from the project blueprint, with emphasis on:

- `assertOwnership()` on every invoice operation — a user must never access another user's invoice (404, not 403)
- Access token in memory only on frontend; refresh token HttpOnly cookie
- Rate limiting: stricter on `/auth/`* routes, general limit on `/api/*`
- Zod validation on all invoice customization fields (especially tax %, currency code, amounts) to prevent malformed/malicious data
- Signature canvas data sanitized/size-limited before storage (prevent oversized payloads)
- File size limits enforced on any uploaded assets (e.g. if logo upload is added later)

---

### 9. Open Questions / Decisions Needed

1. **PDF generation approach** — which library/service will render the customized invoice (fonts, color scheme, drawn signature) to PDF? Needs a build-time spike.
2. **Pricing tier feature gating** — confirm exact limits for Free Forever vs. $6 Plan (invoice count caps, template access, branding removal).
3. **Payment processing for the $6 Plan** — Stripe (or alternative) integration is implied but not yet specified; needs its own scope.
4. **Multi-tax-line support** — single tax % is in scope for v1; confirm if multiple tax lines (e.g. state + federal) are needed later.
5. **Logo upload** — not mentioned in the mind map; confirm whether invoices need a business logo upload in v1 or later.
6. **Email verification** — required at signup, or optional/soft?

