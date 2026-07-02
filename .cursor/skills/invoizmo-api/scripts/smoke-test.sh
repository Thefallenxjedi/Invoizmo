#!/usr/bin/env bash
# Invoizmo API smoke test — run from project root.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
ENV_FILE="$ROOT/backend/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "FAIL: backend/.env not found. Copy backend/.env.example first."
  exit 1
fi

PORT=$(grep -E '^PORT=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d ' "' || true)
PORT="${PORT:-5001}"
BASE="http://localhost:${PORT}"
API="${BASE}/api/v1"
EMAIL="smoke-$(date +%s)@invoizmo.test"
PASSWORD="password123"

pass=0
fail=0

step() {
  echo ""
  echo "==> $1"
}

ok() {
  echo "PASS: $1"
  pass=$((pass + 1))
}

die() {
  echo "FAIL: $1"
  fail=$((fail + 1))
  if [[ "${CONTINUE_ON_FAIL:-0}" != "1" ]]; then
    echo ""
    echo "Summary: $pass passed, $fail failed (aborted)"
    exit 1
  fi
}

json_get() {
  python3 -c "import json,sys; d=json.load(sys.stdin); print($1)" 2>/dev/null
}

step "Health GET /health"
HEALTH=$(curl -sf "${BASE}/health" 2>/dev/null || true)
if echo "$HEALTH" | grep -q '"success":true'; then
  ok "health"
else
  die "health — is server running on port ${PORT}? (${BASE}/health)"
fi

step "Ready GET /ready"
READY=$(curl -sf "${BASE}/ready" 2>/dev/null || true)
if echo "$READY" | grep -q '"status":"ready"'; then
  ok "ready"
else
  die "ready — MongoDB may be disconnected"
fi

step "Register POST /auth/register"
REG=$(curl -sf -X POST "${API}/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\",\"name\":\"Smoke Test\"}" 2>/dev/null || true)

TOKEN=$(echo "$REG" | json_get "d.get('data',{}).get('accessToken','')" || true)

if [[ -z "$TOKEN" ]]; then
  step "Login POST /auth/login (register may have failed)"
  LOGIN=$(curl -sf -X POST "${API}/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}" 2>/dev/null || true)
  TOKEN=$(echo "$LOGIN" | json_get "d.get('data',{}).get('accessToken','')" || true)
fi

if [[ -n "$TOKEN" ]]; then
  ok "auth (token received)"
else
  die "auth — no accessToken in register/login response"
fi

AUTH="Authorization: Bearer ${TOKEN}"

step "GET /users/me"
ME=$(curl -sf "${API}/users/me" -H "$AUTH" 2>/dev/null || true)
if echo "$ME" | grep -q '"success":true'; then
  ok "users/me"
else
  die "users/me — 401 or server error"
fi

step "POST /clients"
CLIENT=$(curl -sf -X POST "${API}/clients" \
  -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"name":"Smoke Client","email":"client@smoke.test"}' 2>/dev/null || true)
CLIENT_ID=$(echo "$CLIENT" | json_get "d.get('data',{}).get('_id','')" || true)
if [[ -n "$CLIENT_ID" ]]; then
  ok "clients create (${CLIENT_ID})"
else
  die "clients create"
fi

step "POST /products"
PRODUCT=$(curl -sf -X POST "${API}/products" \
  -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"name":"Smoke Product","unitPriceCents":10000,"currency":"usd"}' 2>/dev/null || true)
PRODUCT_ID=$(echo "$PRODUCT" | json_get "d.get('data',{}).get('_id','')" || true)
if [[ -n "$PRODUCT_ID" ]]; then
  ok "products create (${PRODUCT_ID})"
else
  die "products create"
fi

step "POST /invoices"
DUE=$(date -v+30d +%Y-%m-%d 2>/dev/null || date -d '+30 days' +%Y-%m-%d 2>/dev/null || echo "2026-12-31")
INVOICE=$(curl -sf -X POST "${API}/invoices" \
  -H "$AUTH" -H "Content-Type: application/json" \
  -d "{\"clientId\":\"${CLIENT_ID}\",\"dueDate\":\"${DUE}\",\"lineItems\":[{\"productId\":\"${PRODUCT_ID}\",\"description\":\"Smoke line\",\"quantity\":1,\"unitPriceCents\":10000,\"taxRateBps\":0}]}" 2>/dev/null || true)
INVOICE_ID=$(echo "$INVOICE" | json_get "d.get('data',{}).get('_id','')" || true)
if [[ -n "$INVOICE_ID" ]]; then
  ok "invoices create (${INVOICE_ID})"
else
  die "invoices create"
fi

step "GET /invoices/:id"
INV_GET=$(curl -sf "${API}/invoices/${INVOICE_ID}" -H "$AUTH" 2>/dev/null || true)
if echo "$INV_GET" | grep -q '"success":true'; then
  ok "invoices get"
else
  die "invoices get"
fi

echo ""
echo "========================================"
echo "Smoke test complete: $pass passed, $fail failed"
echo "Base URL: ${BASE}"
echo "Test user: ${EMAIL}"
echo "========================================"

[[ "$fail" -eq 0 ]]
