---
name: invoizmo-api
description: >-
  Start, verify, and smoke-test the Invoizmo Express backend (auth, clients,
  products, invoices). Use when the user wants to run the API, test endpoints,
  fix Postman/401 issues, check health, or execute the full backend flow.
---

# Invoizmo API

## Quick start

1. **Read port** from `backend/.env` (`PORT`, default `5001`). User may use `5009` to avoid macOS AirPlay on 5000.
2. **Start server** (if not running):
   ```bash
   npm run dev
   ```
   From project root. Confirm log: `Server listening on port <PORT>` and `MongoDB connected`.
3. **Run smoke test**:
   ```bash
   bash .cursor/skills/invoizmo-api/scripts/smoke-test.sh
   ```
4. Report pass/fail per step. If any step fails, follow [troubleshooting.md](troubleshooting.md).

## When user asks to "test the API" or "run Postman flow"

Execute in order:

| Step | Action |
|------|--------|
| 1 | `curl -s http://localhost:<PORT>/health` → expect `success: true` |
| 2 | `POST /api/v1/auth/register` or login if account exists |
| 3 | `GET /api/v1/users/me` with `Authorization: Bearer <token>` |
| 4 | `POST /api/v1/clients` → save `_id` |
| 5 | `POST /api/v1/products` → save `_id` |
| 6 | `POST /api/v1/invoices` using client + product IDs |
| 7 | `GET /api/v1/invoices/:id` |

Prefer `scripts/smoke-test.sh` over hand-written curls for consistency.

## Postman

Files:
- `backend/postman/collection.json` — has collection variables (`baseUrl` defaults to `http://localhost:5009`)
- `backend/postman/environment.json` — optional; select **Invoizmo Local**

**Required order:** Health → Register or Login → everything else.

**Token saving:** Login/register scripts write to `pm.collectionVariables` and environment (if selected). After auth, verify `accessToken` is set (eye icon → Variables).

**401 on protected routes:** User skipped auth, login failed, or `accessToken` is empty. Run register/login first.

**Literal `{{baseUrl}}`:** Re-import collection or select environment; collection has built-in `baseUrl`.

## Key paths

| Item | Location |
|------|----------|
| Env config | `backend/.env` (never commit) |
| API docs | `docs/API.md` |
| Base path | `/api/v1` |
| Health (no auth) | `GET /health`, `GET /ready` |
| Auth | `POST /api/v1/auth/register`, `/login`, `/refresh`, `/logout` |

## Server prerequisites

- `backend/.env` must pass Zod validation (no `YOUR_*` placeholders)
- `MONGODB_URI` must include database name: `.../invoizmo?...`
- JWT secrets min 32 chars; `ENCRYPTION_KEY` = 64 hex chars

## Optional integrations (env-gated)

- **Stripe:** `stripe listen --forward-to localhost:<PORT>/api/v1/payments/webhook`
- **Google OAuth:** only when `GOOGLE_CLIENT_ID` set
- **SMTP:** invoice send skipped gracefully if unset

## MongoDB MCP

When inspecting data, query the `invoizmo` database (not `test`). Users created before the URI fix may be in `test`.

## Additional resources

- For complete API details, see [reference.md](reference.md)
- For invoice status scenarios, see [../../docs/API-INVOICES.md](../../docs/API-INVOICES.md)
- For developer onboarding, see [../../docs/BACKEND.md](../../docs/BACKEND.md)
