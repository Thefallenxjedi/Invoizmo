#!/usr/bin/env bash
# Full API scenario integration tests for Invoizmo.
# Run from project root: bash backend/scripts/api-scenario-test.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ENV_FILE="$ROOT/backend/.env"
PORT=$(grep -E '^PORT=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d ' "' || true)
PORT="${PORT:-5001}"
BASE="http://localhost:${PORT}"
API="${BASE}/api/v1"
COOKIE_JAR=$(mktemp)
REPORT=$(mktemp)
TS=$(date +%s)
EMAIL="scenario-${TS}@invoizmo.test"
PASSWORD="password123"
PASS=0
FAIL=0
SKIP=0

log() { echo "$1" | tee -a "$REPORT"; }

assert_status() {
  local name="$1" expected="$2" actual="$3" body="${4:-}"
  if [[ "$actual" == "$expected" ]]; then
    log "  PASS [$expected] $name"
    PASS=$((PASS + 1))
  else
    log "  FAIL [expected $expected, got $actual] $name"
    [[ -n "$body" ]] && log "       body: $(echo "$body" | head -c 200)"
    FAIL=$((FAIL + 1))
  fi
}

assert_json() {
  local name="$1" expr="$2" json="$3"
  if echo "$json" | python3 -c "import json,sys; d=json.load(sys.stdin); assert ($expr), 'assert failed'; print('ok')" 2>/dev/null; then
    log "  PASS $name"
    PASS=$((PASS + 1))
  else
    log "  FAIL $name"
    FAIL=$((FAIL + 1))
  fi
}

json_field() {
  echo "$1" | python3 -c "import json,sys; d=json.load(sys.stdin); print($2)" 2>/dev/null || true
}

http_code() {
  curl -s -o /tmp/invoizmo_body.json -w "%{http_code}" "$@"
}

http_code_with_cookie() {
  curl -s -o /tmp/invoizmo_body.json -w "%{http_code}" -b "$COOKIE_JAR" -c "$COOKIE_JAR" "$@"
}

body() { cat /tmp/invoizmo_body.json; }

log "========================================"
log "Invoizmo API Scenario Tests"
log "Base: $BASE | $(date -u +%Y-%m-%dT%H:%M:%SZ)"
log "========================================"

# --- Health ---
log ""
log "## Health"
code=$(http_code "$BASE/health")
assert_status "GET /health" 200 "$code"
assert_json "health success" "d['success'] is True" "$(body)"

code=$(http_code "$BASE/ready")
assert_status "GET /ready" 200 "$code"
assert_json "ready status" "d['data']['status']=='ready'" "$(body)"

# --- Auth errors (no token) ---
log ""
log "## Auth — error scenarios"
code=$(http_code "$API/users/me")
assert_status "GET /users/me without token" 401 "$code" "$(body)"

code=$(http_code -X POST "$API/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"nobody@invoizmo.test","password":"wrongpass1"}')
assert_status "POST /auth/login wrong password" 401 "$code"
assert_json "login error code" "d['error']['code']=='UNAUTHORIZED'" "$(body)"

code=$(http_code -X POST "$API/auth/register" -H "Content-Type: application/json" \
  -d '{"email":"bad","password":"short"}')
assert_status "POST /auth/register invalid" 400 "$code"

# --- Auth register + login ---
log ""
log "## Auth — register & login"
code=$(http_code_with_cookie -X POST "$API/auth/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\",\"name\":\"Scenario Test\"}")
assert_status "POST /auth/register" 201 "$code"
TOKEN=$(json_field "$(body)" "d['data']['accessToken']")
USER_ID=$(json_field "$(body)" "d['data']['user']['_id']")
[[ -n "$TOKEN" ]] && log "  PASS token received" && PASS=$((PASS+1)) || { log "  FAIL no token"; FAIL=$((FAIL+1)); }

code=$(http_code_with_cookie -X POST "$API/auth/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}")
assert_status "POST /auth/register duplicate" 409 "$code"

code=$(http_code_with_cookie -X POST "$API/auth/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}")
assert_status "POST /auth/login" 200 "$code"
TOKEN=$(json_field "$(body)" "d['data']['accessToken']")

AUTH=(-H "Authorization: Bearer ${TOKEN}")

code=$(http_code_with_cookie -X POST "$API/auth/refresh")
assert_status "POST /auth/refresh" 200 "$code"
TOKEN=$(json_field "$(body)" "d['data']['accessToken']")
AUTH=(-H "Authorization: Bearer ${TOKEN}")

# --- Users ---
log ""
log "## Users"
code=$(http_code "${AUTH[@]}" "$API/users/me")
assert_status "GET /users/me" 200 "$code"
assert_json "me email matches" "d['data']['email']=='${EMAIL}'" "$(body)"

code=$(http_code "${AUTH[@]}" "$API/users/me/export")
assert_status "GET /users/me/export" 200 "$code"
assert_json "export has user" "'user' in d['data']" "$(body)"

# --- Clients ---
log ""
log "## Clients"
code=$(http_code -X POST "$API/clients" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"name":"Scenario Client","email":"client@scenario.test"}')
assert_status "POST /clients" 201 "$code"
CLIENT_ID=$(json_field "$(body)" "d['data']['_id']")

code=$(http_code "${AUTH[@]}" "$API/clients/${CLIENT_ID}")
assert_status "GET /clients/:id" 200 "$code"

code=$(http_code -X PATCH "$API/clients/${CLIENT_ID}" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"name":"Scenario Client Updated","phone":"+1-555-9999"}')
assert_status "PATCH /clients/:id" 200 "$code"
assert_json "client name updated" "d['data']['name']=='Scenario Client Updated'" "$(body)"

code=$(http_code "${AUTH[@]}" "$API/clients?page=1&limit=5&search=Scenario")
assert_status "GET /clients list+search" 200 "$code"

code=$(http_code "${AUTH[@]}" "$API/clients/000000000000000000000000")
assert_status "GET /clients/:id not found" 404 "$code"

# --- Products ---
log ""
log "## Products"
code=$(http_code -X POST "$API/products" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"name":"Scenario Product","unitPriceCents":10000,"currency":"usd","taxRateBps":500}')
assert_status "POST /products" 201 "$code"
PRODUCT_ID=$(json_field "$(body)" "d['data']['_id']")

code=$(http_code -X POST "$API/products" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"name":"Bad Product","currency":"usd"}')
assert_status "POST /products missing price" 400 "$code"

code=$(http_code -X PATCH "$API/products/${PRODUCT_ID}" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"unitPriceCents":12000,"description":"Updated"}')
assert_status "PATCH /products/:id" 200 "$code"
assert_json "product price updated" "d['data']['unitPriceCents']==12000" "$(body)"

code=$(http_code "${AUTH[@]}" "$API/products/${PRODUCT_ID}")
assert_status "GET /products/:id" 200 "$code"

# --- Invoices — create & draft edit ---
log ""
log "## Invoices — draft"
DUE=$(date -v+30d +%Y-%m-%d 2>/dev/null || date -d '+30 days' +%Y-%m-%d 2>/dev/null || echo "2026-12-31")
code=$(http_code -X POST "$API/invoices" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d "{\"clientId\":\"${CLIENT_ID}\",\"dueDate\":\"${DUE}\",\"lineItems\":[{\"productId\":\"${PRODUCT_ID}\",\"description\":\"Line\",\"quantity\":2,\"unitPriceCents\":12000,\"taxRateBps\":500}]}")
assert_status "POST /invoices" 201 "$code"
INVOICE_ID=$(json_field "$(body)" "d['data']['_id']")
assert_json "invoice draft status" "d['data']['status']=='draft'" "$(body)"

code=$(http_code -X PATCH "$API/invoices/${INVOICE_ID}" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"notes":"Updated notes on draft"}')
assert_status "PATCH /invoices/:id draft" 200 "$code"
assert_json "invoice notes updated" "d['data']['notes']=='Updated notes on draft'" "$(body)"

code=$(http_code -X POST "$API/invoices" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d "{\"clientId\":\"000000000000000000000000\",\"dueDate\":\"${DUE}\",\"lineItems\":[{\"description\":\"X\",\"quantity\":1,\"unitPriceCents\":100,\"taxRateBps\":0}]}")
assert_status "POST /invoices bad client" 404 "$code"

# --- Invoice send ---
log ""
log "## Invoices — send"
code=$(http_code -X POST "$API/invoices/${INVOICE_ID}/send" "${AUTH[@]}")
assert_status "POST /invoices/:id/send" 200 "$code"
assert_json "invoice sent status" "d['data']['status']=='sent'" "$(body)"

code=$(http_code -X PATCH "$API/invoices/${INVOICE_ID}" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d '{"notes":"Should fail"}')
assert_status "PATCH sent invoice (should fail)" 400 "$code"
assert_json "only draft updatable" "'draft' in d['error']['message'].lower() or 'Only draft' in d['error']['message']" "$(body)"

code=$(http_code -X POST "$API/invoices/${INVOICE_ID}/send" "${AUTH[@]}")
assert_status "POST /send again (should fail)" 400 "$code"

# --- Invoice payment link ---
log ""
log "## Invoices — payment link"
code=$(http_code -X POST "$API/invoices/${INVOICE_ID}/payment-link" "${AUTH[@]}")
if [[ "$code" == "200" ]]; then
  assert_status "POST /invoices/:id/payment-link" 200 "$code"
elif [[ "$code" == "400" ]]; then
  log "  SKIP [400] payment-link (Stripe not configured or invalid keys)"
  SKIP=$((SKIP + 1))
else
  assert_status "POST /invoices/:id/payment-link" 200 "$code"
fi

# --- Second invoice for void/draft tests ---
code=$(http_code -X POST "$API/invoices" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d "{\"clientId\":\"${CLIENT_ID}\",\"dueDate\":\"${DUE}\",\"lineItems\":[{\"description\":\"Void test\",\"quantity\":1,\"unitPriceCents\":5000,\"taxRateBps\":0}]}")
INVOICE_DRAFT2=$(json_field "$(body)" "d['data']['_id']")

code=$(http_code -X POST "$API/invoices/${INVOICE_DRAFT2}/void" "${AUTH[@]}")
assert_status "POST /invoices/:id/void from draft" 200 "$code"
assert_json "void status" "d['data']['status']=='void'" "$(body)"

code=$(http_code -X POST "$API/invoices/${INVOICE_DRAFT2}/void" "${AUTH[@]}")
assert_status "POST /void already void" 400 "$code"

# --- Void sent invoice ---
log ""
log "## Invoices — void sent"
code=$(http_code -X POST "$API/invoices/${INVOICE_ID}/void" "${AUTH[@]}")
assert_status "POST /void sent invoice" 200 "$code"
assert_json "sent voided" "d['data']['status']=='void'" "$(body)"

code=$(http_code -X POST "$API/invoices/${INVOICE_ID}/payment-link" "${AUTH[@]}")
assert_status "payment-link on void (fail)" 400 "$code"

# --- PDF & list ---
log ""
log "## Invoices — pdf & list"
code=$(http_code -X POST "$API/invoices" "${AUTH[@]}" -H "Content-Type: application/json" \
  -d "{\"clientId\":\"${CLIENT_ID}\",\"dueDate\":\"${DUE}\",\"lineItems\":[{\"description\":\"PDF test\",\"quantity\":1,\"unitPriceCents\":1000,\"taxRateBps\":0}]}")
INVOICE_PDF=$(json_field "$(body)" "d['data']['_id']")

code=$(curl -s -o /tmp/invoizmo.pdf -w "%{http_code}" "${AUTH[@]}" "$API/invoices/${INVOICE_PDF}/pdf")
if [[ "$code" == "200" ]] && [[ -s /tmp/invoizmo.pdf ]]; then
  log "  PASS [200] GET /invoices/:id/pdf (non-empty)"
  PASS=$((PASS + 1))
else
  log "  FAIL GET /invoices/:id/pdf code=$code"
  FAIL=$((FAIL + 1))
fi

code=$(http_code "${AUTH[@]}" "$API/invoices?status=draft&limit=5")
assert_status "GET /invoices filter draft" 200 "$code"

# --- Soft delete invoice ---
code=$(http_code -X DELETE "$API/invoices/${INVOICE_PDF}" "${AUTH[@]}")
assert_status "DELETE /invoices/:id" 200 "$code"

code=$(http_code "${AUTH[@]}" "$API/invoices/${INVOICE_PDF}")
assert_status "GET deleted invoice (404)" 404 "$code"

# --- Soft delete product & client ---
log ""
log "## Soft delete client & product"
code=$(http_code -X DELETE "$API/products/${PRODUCT_ID}" "${AUTH[@]}")
assert_status "DELETE /products/:id" 200 "$code"
code=$(http_code "${AUTH[@]}" "$API/products/${PRODUCT_ID}")
assert_status "GET deleted product (404)" 404 "$code"

code=$(http_code -X DELETE "$API/clients/${CLIENT_ID}" "${AUTH[@]}")
assert_status "DELETE /clients/:id" 200 "$code"
code=$(http_code "${AUTH[@]}" "$API/clients/${CLIENT_ID}")
assert_status "GET deleted client (404)" 404 "$code"

# --- Payments webhook ---
log ""
log "## Payments webhook"
code=$(http_code -X POST "$API/payments/webhook" -H "Content-Type: application/json" -d '{}')
assert_status "POST /payments/webhook no signature" 400 "$code"

# --- Logout ---
log ""
log "## Auth — logout"
code=$(http_code_with_cookie -X POST "$API/auth/logout" "${AUTH[@]}")
assert_status "POST /auth/logout" 200 "$code"

code=$(http_code "${AUTH[@]}" "$API/users/me")
assert_status "GET /users/me after logout (token still valid until expiry)" 200 "$code"

# --- Write IDs for DB verification ---
VERIFY_FILE="$ROOT/backend/scripts/.last-test-ids.json"
python3 - <<PY
import json
data = {
  "email": "${EMAIL}",
  "userId": "${USER_ID}",
  "clientId": "${CLIENT_ID}",
  "productId": "${PRODUCT_ID}",
  "invoiceId": "${INVOICE_ID}",
  "invoiceDraft2": "${INVOICE_DRAFT2}",
  "invoicePdf": "${INVOICE_PDF}",
}
with open("${VERIFY_FILE}", "w") as f:
    json.dump(data, f, indent=2)
print("Wrote", "${VERIFY_FILE}")
PY

log ""
log "========================================"
log "SUMMARY: $PASS passed, $FAIL failed, $SKIP skipped"
log "Test user: $EMAIL"
log "User ID: $USER_ID"
log "Report: $REPORT"
log "========================================"

rm -f "$COOKIE_JAR"
[[ "$FAIL" -eq 0 ]]
