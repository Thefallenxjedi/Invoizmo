# Invoizmo Backend — Developer Guide

This document helps any developer pick up the project and continue building (frontend, integrations, or new API features).

**Related docs**

| Document | Purpose |
|----------|---------|
| [API.md](./API.md) | Full endpoint reference, status codes, error scenarios |
| [../README.md](../README.md) | Setup, env vars, scripts |
| [../backend/postman/](../backend/postman/) | Importable Postman collection + environment |
| [../.cursor/skills/invoizmo-api/](../.cursor/skills/invoizmo-api/) | Agent skill + smoke test script |

---

## What is built

Invoizmo is a **backend-first** invoicing API. The React frontend is intentionally deferred.

| Module | Status | Notes |
|--------|--------|-------|
| Auth (email/password) | Done | JWT access + HttpOnly refresh cookie rotation |
| Auth (Google OAuth) | Done | Env-gated; redirects to `CLIENT_URL` |
| Users (`/users/me`) | Done | Profile, GDPR export, account deletion |
| Clients | Done | CRUD, soft delete, pagination, search |
| Products | Done | CRUD, prices in **cents**, tax in **basis points** |
| Invoices | Done | Draft → sent → paid/overdue/void, PDF, email |
| Payments (Stripe) | Done | Checkout link + webhook marks paid |
| Cron | Done | Overdue detection + reminder emails |
| Socket.io | Done | Real-time invoice events per user |
| Frontend | **Not started** | Build against this API |

---

## Tech stack

- **Runtime:** Node.js 22+, Express 5, TypeScript (strict)
- **Database:** MongoDB via Mongoose (Atlas or local)
- **Validation:** Zod (env + request bodies)
- **Auth:** JWT (15m access) + bcrypt-hashed refresh tokens (7d cookie)
- **Integrations:** Stripe, Nodemailer (SMTP), optional Sentry

---

## Project layout

```
backend/src/
├── config/          env.ts, db.ts, passport.ts, logger.ts
├── middleware/      requireAuth, validate, sanitizeRequest, errorHandler
├── modules/
│   ├── auth/        register, login, refresh, logout, Google OAuth
│   ├── users/       me, export, delete account
│   ├── clients/     CRUD
│   ├── products/    CRUD
│   ├── invoices/    CRUD + send, void, pdf, payment-link
│   └── payments/    Stripe webhook
├── services/        email, pdf, cron
├── sockets/         Socket.io with JWT handshake
├── routes/          mounts /api/v1/*
├── app.ts           middleware stack, rate limits, health
└── server.ts        HTTP server + Socket.io + cron
```

---

## Local development

```bash
cp backend/.env.example backend/.env
# Fill secrets — see README.md
npm ci --prefix backend
npm run dev          # from project root
```

**Port:** Read `PORT` from `backend/.env` (default `5001`; many devs use `5009` to avoid macOS AirPlay on 5000).

**Verify:**

```bash
bash .cursor/skills/invoizmo-api/scripts/smoke-test.sh
```

---

## API conventions

### Base URL

```
http://localhost:<PORT>/api/v1
```

Health checks are **outside** the versioned API: `GET /health`, `GET /ready`.

### Response envelope

All JSON responses use:

```json
{ "success": true, "data": { ... } }
```

```json
{ "success": false, "error": { "code": "...", "message": "...", "fields": { ... } } }
```

Paginated lists add `pagination: { total, page, limit, totalPages }`.

### Authentication

1. `POST /auth/register` or `POST /auth/login` → receive `accessToken` in JSON body.
2. Refresh token is set as **HttpOnly cookie** on path `/api/v1/auth` (not in JSON).
3. Send `Authorization: Bearer <accessToken>` on protected routes.
4. `POST /auth/refresh` rotates tokens using the cookie (no body).

**Frontend tip:** Store `accessToken` in memory or secure storage; use refresh before expiry (15 minutes). Enable `credentials: 'include'` for cookie-based refresh.

### Ownership model

Every resource belongs to a `userId`. Accessing another user's ID returns **404** (not 403) to avoid leaking existence.

### Soft delete

Clients, products, invoices, and users use `isDeleted` + `deletedAt`. Deleted records are hidden from queries and purged by TTL after 90 days.

### Money fields

| Field | Meaning | Example |
|-------|---------|---------|
| `unitPriceCents` | Price in cents | `15000` = $150.00 |
| `taxRateBps` | Tax in basis points | `800` = 8% |
| `subtotalCents`, `taxCents`, `totalCents` | Invoice totals (server-computed) | — |

---

## Invoice lifecycle (business view)

This is the core domain flow a frontend must implement.

```mermaid
stateDiagram-v2
    [*] --> draft: POST /invoices
    draft --> draft: PATCH /invoices/:id (edit)
    draft --> sent: POST /invoices/:id/send
    draft --> void: POST /invoices/:id/void
    draft --> [*]: DELETE /invoices/:id (soft delete)
    sent --> overdue: Cron (past dueDate)
    sent --> paid: Stripe webhook
    sent --> void: POST /invoices/:id/void
    overdue --> paid: Stripe webhook
    overdue --> void: POST /invoices/:id/void
    paid --> [*]: terminal
    void --> [*]: terminal
```

| User action | API | Allowed when |
|-------------|-----|--------------|
| Create invoice | `POST /invoices` | Always (authenticated) |
| Edit / change line items | `PATCH /invoices/:id` | `status === draft` |
| Send to client (email + PDF) | `POST /invoices/:id/send` | `status === draft` |
| Get payment link | `POST /invoices/:id/payment-link` | `status === sent` or `overdue` |
| Mark paid | Stripe webhook (automatic) | `sent` or `overdue` |
| Void / discard | `POST /invoices/:id/void` | Not `paid` or already `void` |
| Soft delete | `DELETE /invoices/:id` | Any status (ownership required) |
| Download PDF | `GET /invoices/:id/pdf` | Any non-deleted invoice |

---

## Real-time events (Socket.io)

Connect to the same host/port as the API:

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:5009', {
  auth: { token: accessToken },
});

socket.on('invoice:created', (p) => console.log(p));
socket.on('invoice:updated', (p) => console.log(p));
socket.on('invoice:paid', (p) => console.log(p));
socket.on('invoice:overdue', (p) => console.log(p));
```

Payload shape: `{ invoiceId, status }`.

---

## Optional integrations

### Stripe (local)

```bash
stripe listen --forward-to localhost:<PORT>/api/v1/payments/webhook
```

Set `STRIPE_WEBHOOK_SECRET` from CLI output.

### Email

If SMTP env vars are unset, `send` still succeeds but email is skipped (logged as warning). Configure SMTP for real delivery.

### Google OAuth

Requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`. Without them, `GET /auth/google` returns 404.

---

## Rate limits

| Scope | Limit |
|-------|-------|
| All `/api/*` | 100 requests / minute / IP |
| `/api/v1/auth/*` | 10 failed attempts / minute / IP (successful logins not counted) |

429 responses use the default `express-rate-limit` body (not the Invoizmo error envelope). Retry after `Retry-After` header.

---

## Security notes

- Env validated at startup (Zod) — server crashes on bad config.
- Helmet, CORS allowlist, request sanitization (Express 5 compatible).
- Login lockout: 5 failed attempts → 15-minute lock (`ACCOUNT_LOCKED`).
- Refresh token reuse revokes all sessions for that user.
- Never commit `backend/.env`.

---

## Suggested frontend build order

1. **Auth pages** — register, login, token refresh, logout
2. **Dashboard shell** — layout, protected routes, `GET /users/me`
3. **Clients CRUD** — list with search/pagination
4. **Products CRUD** — cents/bps input formatting
5. **Invoices** — create draft → edit → send → list by status
6. **Invoice detail** — PDF download, payment link button, void
7. **Socket.io** — live status badges on invoice list
8. **Stripe redirect** — handle `?payment=success` on `CLIENT_URL`

Use `CLIENT_URL` and `CORS_ORIGINS` in `.env` for your Vite/React dev server (e.g. `http://localhost:5173`).

---

## Adding a new endpoint (checklist)

1. Define Zod schema in `module/*.schema.ts`
2. Add service logic in `module/*.service.ts`
3. Add controller + route with `requireAuth` and `validate()`
4. Use `assertOwnership()` for resource-by-ID routes
5. Document in `docs/API.md`
6. Add Postman request to `backend/postman/collection.json`
7. Extend smoke test if it's a critical path

---

## Testing

| Method | Command / file |
|--------|----------------|
| Smoke test (curl) | `bash .cursor/skills/invoizmo-api/scripts/smoke-test.sh` |
| Postman | Import `backend/postman/collection.json` |
| Typecheck | `npm run typecheck` |
| CI | `.github/workflows/ci.yml` |

---

## Documentation standards (why API.md looks the way it does)

Industry practice (Stripe, Microsoft REST guidelines, Zalando API guidelines) recommends:

- Document **every endpoint** with method, path, auth, body, and success shape
- List **HTTP status codes per scenario** (not just happy path)
- Use a **consistent error envelope** with machine-readable `code` + human `message`
- Include **field-level validation errors** where applicable
- Document **state machines** (invoice statuses) and which transitions are legal
- Provide **executable examples** (curl / Postman)

See [API.md](./API.md) for the full reference.
