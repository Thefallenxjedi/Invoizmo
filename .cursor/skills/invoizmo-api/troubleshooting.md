# Invoizmo API — Troubleshooting

## Symptom → fix

| Symptom | Cause | Fix |
|---------|-------|-----|
| `ECONNREFUSED` | Server not running | `npm run dev` from project root |
| `EADDRINUSE` | Port taken / multiple dev servers | Kill stale process; change `PORT` in `.env` |
| `Could not read package.json` | Wrong cwd | Run from project root, not `backend/` alone for root scripts |
| 500 on register | Old `express-mongo-sanitize` issue | Use `sanitizeRequest` middleware (already in codebase) |
| 401 on login | User doesn't exist or wrong password | Run register first; use credentials from last successful register |
| 401 on all protected routes | No token | Register/login; check `accessToken` in Postman variables |
| `Bearer ` empty in Postman | Token not saved | Re-import collection; run login; check Variables panel |
| `{{baseUrl}}` literal in URL | Variables not resolved | Re-import collection or select **Invoizmo Local** environment |
| Users in wrong DB | URI missing db name | Set `MONGODB_URI=.../invoizmo?retryWrites=true&w=majority` |
| Env validation crash on start | Placeholder secrets in `.env` | Replace `YOUR_*` / example values with real secrets |
| Health 200 but ready fails | MongoDB down | Check Atlas IP allowlist and connection string |

## Verify server is up

```bash
PORT=$(grep -E '^PORT=' backend/.env | cut -d= -f2 | tr -d '"' || echo 5001)
curl -s "http://localhost:${PORT}/health"
curl -s "http://localhost:${PORT}/ready"
```

## Verify auth manually

```bash
PORT=$(grep -E '^PORT=' backend/.env | cut -d= -f2 | tr -d '"' || echo 5001)
BASE="http://localhost:${PORT}/api/v1"

# Register (409 = already exists, then use login)
curl -s -X POST "$BASE/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"email":"smoke@invoizmo.test","password":"password123","name":"Smoke Test"}'

# Login
curl -s -X POST "$BASE/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"smoke@invoizmo.test","password":"password123"}'
```

Use `accessToken` from response for `Authorization: Bearer <token>`.
