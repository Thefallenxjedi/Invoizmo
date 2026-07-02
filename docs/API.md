# Invoizmo API Reference

Complete API documentation for developers building against the Invoizmo backend.

**See also:** [BACKEND.md](./BACKEND.md) (architecture, setup, frontend guide)

---

## Base URL & versioning

| Item | Value |
|------|-------|
| API base | `http://localhost:<PORT>/api/v1` |
| Health (no version) | `GET /health`, `GET /ready` |
| Port | From `backend/.env` → `PORT` (default `5001`) |

Replace `<PORT>` with your configured port (e.g. `5009`).

---

## Global conventions

### Authentication header

Protected routes require:

```
Authorization: Bearer <accessToken>
```

Obtain `accessToken` from `POST /auth/register` or `POST /auth/login`. Refresh via `POST /auth/refresh` (uses HttpOnly `refreshToken` cookie on `/api/v1/auth`).

### Success response

```json
{
  "success": true,
  "data": { }
}
```

### Paginated success

```json
{
  "success": true,
  "data": [ ],
  "pagination": {
    "total": 42,
    "page": 1,
    "limit": 20,
    "totalPages": 3
  }
}
```

### Error response

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable explanation",
    "fields": {
      "email": ["Invalid email"]
    }
  }
}
```

`fields` is present only for validation errors.

### Global HTTP status codes

| HTTP | When | Retry? |
|------|------|--------|
| **200** | Successful GET, PATCH, POST (non-create) | — |
| **201** | Resource created | — |
| **400** | Malformed JSON, validation failure, invalid business action | No |
| **401** | Missing/invalid/expired token, bad login | Refresh or re-login |
| **403** | Insufficient role | No |
| **404** | Route or resource not found (includes wrong owner) | No |
| **409** | Conflict (duplicate email) | No |
| **429** | Rate limit or account lockout | Yes, after delay |
| **500** | Unhandled server error | Yes, with backoff |
| **503** | Database not ready | Yes |

### Global error codes

| Code | HTTP | Meaning |
|------|------|---------|
| `VALIDATION_ERROR` | 400 | Zod validation failed |
| `INVALID_REQUEST` | 400 | Valid JSON but business rule violated |
| `UNAUTHORIZED` | 401 | Auth required or bad credentials |
| `TOKEN_EXPIRED` | 401 | Access JWT expired |
| `TOKEN_INVALID` | 401 | Access JWT malformed/invalid |
| `REFRESH_TOKEN_INVALID` | 401 | Missing, invalid, or reused refresh token |
| `FORBIDDEN` | 403 | Role not allowed |
| `NOT_FOUND` | 404 | Resource or route not found |
| `CONFLICT` | 409 | Duplicate resource |
| `ACCOUNT_LOCKED` | 429 | Too many failed logins (15 min lock) |
| `CONFIRM_TEXT_MISMATCH` | 400 | Account deletion confirm text wrong |
| `INTERNAL_ERROR` | 500 | Unexpected server error |
| `NOT_READY` | 503 | MongoDB disconnected |

### Rate limits

- **100 req/min** on all `/api/*` (per IP)
- **10 failed auth req/min** on `/api/v1/auth/*` (successful logins excluded)

429 responses may use the default rate-limiter JSON. Check `Retry-After` header.

---

## Health

### GET /health

**Auth:** No | **Success:** 200 `{ "success": true, "data": { "status": "ok" } }`

### GET /ready

**Auth:** No

| Scenario | HTTP | Response |
|----------|------|----------|
| MongoDB connected | 200 | `status: ready` |
| MongoDB down | 503 | `code: NOT_READY` |

---

## Auth

### POST /auth/register

**Body:** `{ "email", "password" (min 8), "name"? }`

| Scenario | HTTP | Code |
|----------|------|------|
| Created | 201 | — |
| Email exists | 409 | `CONFLICT` |
| Invalid input | 400 | `VALIDATION_ERROR` |

Sets HttpOnly `refreshToken` cookie. Returns `accessToken` in body.

### POST /auth/login

| Scenario | HTTP | Code |
|----------|------|------|
| Valid credentials | 200 | — |
| Wrong email/password | 401 | `UNAUTHORIZED` |
| Account locked | 429 | `ACCOUNT_LOCKED` |

### POST /auth/refresh

Uses refresh cookie. No body.

| Scenario | HTTP | Code |
|----------|------|------|
| Valid cookie | 200 | — |
| Missing cookie | 401 | `REFRESH_TOKEN_INVALID` |
| Token reuse | 401 | `REFRESH_TOKEN_INVALID` (all sessions revoked) |

### POST /auth/logout

**Auth:** Yes | **Success:** 200

### GET /auth/google

| Scenario | HTTP |
|----------|------|
| Configured | 302 redirect |
| Not configured | 404 |

---

## Users (auth required)

### GET /users/me — 200 profile | 401 no token | 404 deleted user

### GET /users/me/export — 200 GDPR export

### DELETE /users/me

**Body:** `{ "confirmText": "DELETE MY ACCOUNT" }`

| Scenario | HTTP | Code |
|----------|------|------|
| Deleted | 200 | — |
| Wrong text | 400 | `CONFIRM_TEXT_MISMATCH` |

---

## Clients (auth required)

### POST /clients

```json
{
  "name": "Acme Corp",
  "email": "billing@acme.com",
  "company": "Acme Corp",
  "address": "123 Main St",
  "phone": "+1-555-0100",
  "notes": "VIP"
}
```

| Scenario | HTTP | Code |
|----------|------|------|
| Created | 201 | — |
| Validation error | 400 | `VALIDATION_ERROR` |

### GET /clients — `?page=1&limit=20&search=acme`

### GET /clients/:id | PATCH | DELETE

| Scenario | HTTP | Code |
|----------|------|------|
| Success | 200/201 | — |
| Not found / wrong owner | 404 | `NOT_FOUND` |

---

## Products (auth required)

### POST /products

```json
{
  "name": "Consulting Hour",
  "unitPriceCents": 15000,
  "currency": "usd",
  "taxRateBps": 800,
  "description": "Optional",
  "sku": "SVC-001"
}
```

`unitPriceCents` = cents (15000 = $150). `taxRateBps` = basis points (800 = 8%).

| Scenario | HTTP | Code |
|----------|------|------|
| Created | 201 | — |
| Missing unitPriceCents | 400 | `VALIDATION_ERROR` |

### GET /products — paginated + search

### GET/PATCH/DELETE /products/:id — same 404 pattern as clients

---

## Invoices

Full status scenarios: [API-INVOICES.md](./API-INVOICES.md)

Auth & users errors: [API-AUTH-USERS.md](./API-AUTH-USERS.md)

### Invoice statuses

| Status | Meaning |
|--------|---------|
| `draft` | Created, editable |
| `sent` | Sent to client |
| `overdue` | Past due (cron) |
| `paid` | Stripe payment received |
| `void` | Cancelled / discarded |

### POST /invoices — 201 draft

### GET /invoices — `?status=draft|sent|paid|overdue|void&search=INV`

### GET /invoices/:id/pdf — 200 PDF binary

### PATCH /invoices/:id — draft only (400 if sent/paid/void)

### POST /invoices/:id/send — draft → sent

### POST /invoices/:id/payment-link — sent/overdue only

### POST /invoices/:id/void — not paid (400 if paid or already void)

### DELETE /invoices/:id — soft delete

---

## Payments

### POST /payments/webhook

Stripe signature required. `checkout.session.completed` → invoice `paid`.

| Scenario | HTTP | Code |
|----------|------|------|
| Processed | 200 | — |
| Duplicate event | 200 | idempotent |
| Bad signature | 400 | `INVALID_REQUEST` |

---

## Socket.io

Connect with `auth: { token: accessToken }`.

| Event | Payload |
|-------|---------|
| `invoice:created` | `{ invoiceId, status }` |
| `invoice:updated` | `{ invoiceId, status }` |
| `invoice:paid` | `{ invoiceId, status }` |
| `invoice:overdue` | `{ invoiceId, status }` |

---

## Postman

Import `backend/postman/collection.json` + `environment.json`. Run: Health → Auth → Users → Clients → Products → Invoices.

Smoke test: `bash .cursor/skills/invoizmo-api/scripts/smoke-test.sh`

---

## Detailed references

- [API-INVOICES.md](./API-INVOICES.md) — Invoice status machine, void/send/pay scenarios, all invoice errors
- [API-AUTH-USERS.md](./API-AUTH-USERS.md) — Auth, tokens, login lockout, account deletion errors
- [BACKEND.md](./BACKEND.md) — Architecture, setup, frontend build order
