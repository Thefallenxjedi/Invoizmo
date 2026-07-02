# Invoizmo

Production-ready invoicing backend built with Express 5, TypeScript, and MongoDB.

## Prerequisites

- Node.js 22+ (Active LTS)
- MongoDB (local or [MongoDB Atlas](https://www.mongodb.com/atlas))
- Optional: Stripe account, SMTP provider (e.g. Resend), Google OAuth credentials

## Quick start

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your secrets (see below)
npm ci --prefix backend
npm run dev
```

Or from the `backend/` folder: `cd backend && npm ci && npm run dev`

Server URL depends on `PORT` in `backend/.env` (default **5001** on macOS — avoid 5000, AirPlay uses it).

### Generate secrets

```bash
# JWT secrets (run twice for access + refresh)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Encryption key (32 bytes hex)
openssl rand -hex 32
```

## Environment variables

Copy [`backend/.env.example`](backend/.env.example) and fill in:

| Variable | Required | Notes |
|----------|----------|-------|
| `MONGODB_URI` | Yes | Local or Atlas connection string |
| `JWT_ACCESS_SECRET` | Yes | Min 32 chars |
| `JWT_REFRESH_SECRET` | Yes | Different from access secret |
| `CLIENT_URL` | Yes | Frontend origin for OAuth redirects |
| `CORS_ORIGINS` | Yes | Comma-separated allowed origins |
| `ENCRYPTION_KEY` | Yes | 64 hex chars |
| `STRIPE_*` | For payments | Test keys from Stripe dashboard |
| `SMTP_*` | For email | Skipped gracefully if unset |
| `GOOGLE_*` | For OAuth | Routes disabled if unset |

## API overview

Base path: `/api/v1`

| Module | Endpoints |
|--------|-----------|
| Auth | `POST /auth/register`, `/login`, `/refresh`, `/logout`, `GET /google` |
| Users | `GET /users/me`, `/me/export`, `DELETE /users/me` |
| Clients | CRUD at `/clients` |
| Products | CRUD at `/products` |
| Invoices | CRUD + `POST /:id/send`, `/:id/payment-link`, `/:id/void`, `GET /:id/pdf` |
| Payments | `POST /payments/webhook` (Stripe) |

Health checks (no auth): `GET /health`, `GET /ready`

Full endpoint documentation: [`docs/API.md`](docs/API.md)  
Developer onboarding & architecture: [`docs/BACKEND.md`](docs/BACKEND.md)  
Invoice status scenarios & errors: [`docs/API-INVOICES.md`](docs/API-INVOICES.md)  
Auth & users error reference: [`docs/API-AUTH-USERS.md`](docs/API-AUTH-USERS.md)

## Postman

1. Import [`backend/postman/collection.json`](backend/postman/collection.json)
2. Import [`backend/postman/environment.json`](backend/postman/environment.json)
3. Run requests in order: register → login → me → clients → products → invoice → send

## Stripe webhooks (local)

```bash
stripe listen --forward-to localhost:5000/api/v1/payments/webhook
```

Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET` in `.env`.

## Socket.io

Connect with JWT in handshake:

```javascript
import { io } from 'socket.io-client';
const socket = io('http://localhost:5000', {
  auth: { token: accessToken },
});
socket.on('invoice:paid', (payload) => console.log(payload));
```

Events: `invoice:created`, `invoice:updated`, `invoice:paid`, `invoice:overdue`

## Scripts

```bash
npm run dev        # Development with hot reload
npm run build      # Compile to dist/
npm run start      # Run compiled output
npm run typecheck  # TypeScript check
```

## Security

Follows the blueprint in [`instruction.md`](instruction.md):

- Zod-validated env (crash on misconfiguration)
- Helmet, CORS allowlist, rate limits, mongo-sanitize
- JWT access (15m) + HttpOnly refresh cookie (7d) with rotation
- `assertOwnership` on all resource-by-ID routes (404, not 403)
- Soft delete + TTL indexes on deleted records
- Winston logging (no secrets in logs); optional Sentry

## Project structure

```
backend/src/
├── config/       # env, db, passport, logger
├── middleware/   # auth, validation, errors
├── modules/      # auth, users, clients, products, invoices, payments
├── services/     # email, pdf, cron
├── sockets/      # Socket.io
└── utils/        # jwt, encryption, ownership
```

Frontend is intentionally deferred — build the React SPA after the Postman flow passes.
