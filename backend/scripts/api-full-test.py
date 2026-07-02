#!/usr/bin/env python3
"""Full API test runner — real HTTP calls via urllib. Prints IDs for MongoDB MCP verification."""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENV = ROOT / "backend" / ".env"
PORT = "5001"
for line in ENV.read_text().splitlines():
    if line.startswith("PORT="):
        PORT = line.split("=", 1)[1].strip().strip('"')
        break

BASE = f"http://localhost:{PORT}"
API = f"{BASE}/api/v1"
TS = int(time.time())
EMAIL = f"fulltest-{TS}@invoizmo.test"
PASSWORD = "password123"
RESULTS = {"pass": 0, "fail": 0, "skip": 0, "cases": [], "ids": {}}
COOKIE_JAR = CookieJar()
OPENER = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(COOKIE_JAR))


def record(name, ok, detail=""):
    RESULTS["cases"].append({"name": name, "ok": ok, "detail": detail})
    if ok:
        RESULTS["pass"] += 1
        print(f"  PASS  {name}")
    else:
        RESULTS["fail"] += 1
        print(f"  FAIL  {name} — {detail}")


def skip(name, reason):
    RESULTS["skip"] += 1
    RESULTS["cases"].append({"name": name, "ok": None, "detail": reason})
    print(f"  SKIP  {name} — {reason}")


def request(method, url, body=None, token=None, raw=False):
    headers = {}
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    else:
        data = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with OPENER.open(req, timeout=30) as resp:
            raw_body = resp.read()
            code = resp.getcode()
            if raw:
                return code, raw_body
            try:
                return code, json.loads(raw_body.decode())
            except json.JSONDecodeError:
                return code, {"_raw": raw_body.decode(errors="replace")[:500]}
    except urllib.error.HTTPError as e:
        raw_body = e.read()
        try:
            return e.code, json.loads(raw_body.decode())
        except json.JSONDecodeError:
            return e.code, {"_raw": raw_body.decode(errors="replace")[:500]}


def main():
    print(f"=== Invoizmo Full API Test (HTTP) ===")
    print(f"Base: {BASE}\n")

    # HEALTH
    print("## Health")
    c, b = request("GET", f"{BASE}/health")
    record("GET /health", c == 200 and b.get("success"), str(b)[:120])
    c, b = request("GET", f"{BASE}/ready")
    record("GET /ready", c == 200 and b.get("data", {}).get("status") == "ready", str(b)[:120])

    # AUTH ERRORS
    print("\n## Auth errors")
    c, b = request("GET", f"{API}/users/me")
    record("GET /users/me no auth → 401", c == 401, f"code={c}")
    c, b = request("POST", f"{API}/auth/login", {"email": "x@y.com", "password": "wrongpass1"})
    record("POST /auth/login bad creds → 401", c == 401, f"code={c}")
    c, b = request("POST", f"{API}/auth/register", {"email": "bad", "password": "short"})
    record("POST /auth/register invalid → 400", c == 400, f"code={c}")
    c, b = request("POST", f"{API}/auth/refresh")
    record("POST /auth/refresh no cookie → 401", c == 401, f"code={c}")

    # AUTH REGISTER / LOGIN / REFRESH
    print("\n## Auth success")
    c, b = request("POST", f"{API}/auth/register", {"email": EMAIL, "password": PASSWORD, "name": "Full Test"})
    record("POST /auth/register → 201", c == 201 and b.get("success"), str(b)[:120])
    token = b.get("data", {}).get("accessToken", "")
    user_id = b.get("data", {}).get("user", {}).get("_id", "")
    RESULTS["ids"]["email"] = EMAIL
    RESULTS["ids"]["userId"] = user_id

    c, b = request("POST", f"{API}/auth/register", {"email": EMAIL, "password": PASSWORD})
    record("POST /auth/register duplicate → 409", c == 409, f"code={c}")

    c, b = request("POST", f"{API}/auth/login", {"email": EMAIL, "password": PASSWORD})
    record("POST /auth/login → 200", c == 200, f"code={c}")
    token = b.get("data", {}).get("accessToken", token)

    c, b = request("POST", f"{API}/auth/refresh")
    record("POST /auth/refresh → 200", c == 200 and b.get("data", {}).get("accessToken"), f"code={c}")
    token = b.get("data", {}).get("accessToken", token)

    # USERS
    print("\n## Users")
    c, b = request("GET", f"{API}/users/me", token=token)
    record("GET /users/me → 200", c == 200 and b.get("data", {}).get("email") == EMAIL, str(b)[:120])
    c, b = request("GET", f"{API}/users/me/export", token=token)
    record("GET /users/me/export → 200", c == 200 and "user" in b.get("data", {}), f"code={c}")
    c, b = request("DELETE", f"{API}/users/me", {"confirmText": "WRONG"}, token=token)
    record("DELETE /users/me wrong confirm → 400", c == 400, f"code={c}")

    # CLIENTS
    print("\n## Clients")
    c, b = request("POST", f"{API}/clients", {"name": "Full Client", "email": "fullclient@test.com"}, token=token)
    record("POST /clients → 201", c == 201, str(b)[:120])
    client_id = b.get("data", {}).get("_id", "")
    RESULTS["ids"]["clientId"] = client_id

    c, b = request("GET", f"{API}/clients/{client_id}", token=token)
    record("GET /clients/:id → 200", c == 200, f"code={c}")

    c, b = request("PATCH", f"{API}/clients/{client_id}", {"name": "Full Client Updated", "phone": "+99"}, token=token)
    record("PATCH /clients/:id → 200", c == 200 and b.get("data", {}).get("name") == "Full Client Updated", str(b)[:120])

    c, b = request("GET", f"{API}/clients?search=Updated&limit=5", token=token)
    record("GET /clients?search → 200", c == 200 and b.get("pagination"), f"code={c}")

    c, b = request("GET", f"{API}/clients/000000000000000000000000", token=token)
    record("GET /clients/:id missing → 404", c == 404, f"code={c}")

    # PRODUCTS
    print("\n## Products")
    c, b = request("POST", f"{API}/products", {"name": "Full Product", "unitPriceCents": 5000, "currency": "usd"}, token=token)
    record("POST /products → 201", c == 201, str(b)[:120])
    product_id = b.get("data", {}).get("_id", "")
    RESULTS["ids"]["productId"] = product_id

    c, b = request("POST", f"{API}/products", {"name": "Bad"}, token=token)
    record("POST /products no price → 400", c == 400, f"code={c}")

    c, b = request("PATCH", f"{API}/products/{product_id}", {"unitPriceCents": 7500}, token=token)
    record("PATCH /products/:id → 200", c == 200 and b.get("data", {}).get("unitPriceCents") == 7500, f"code={c}")

    c, b = request("GET", f"{API}/products?search=Full", token=token)
    record("GET /products?search → 200", c == 200, f"code={c}")

    c, b = request("GET", f"{API}/products/{product_id}", token=token)
    record("GET /products/:id → 200", c == 200, f"code={c}")

    # INVOICES
    print("\n## Invoices")
    due = "2026-12-31"
    c, b = request("POST", f"{API}/invoices", {
        "clientId": client_id, "dueDate": due,
        "lineItems": [{"productId": product_id, "description": "Line", "quantity": 2, "unitPriceCents": 7500, "taxRateBps": 0}]
    }, token=token)
    record("POST /invoices → 201 draft", c == 201 and b.get("data", {}).get("status") == "draft", str(b)[:120])
    inv_id = b.get("data", {}).get("_id", "")
    RESULTS["ids"]["invoiceId"] = inv_id

    c, b = request("PATCH", f"{API}/invoices/{inv_id}", {"notes": "DB verify notes"}, token=token)
    record("PATCH /invoices/:id draft → 200", c == 200, f"code={c}")

    c, b = request("POST", f"{API}/invoices", {
        "clientId": "000000000000000000000000", "dueDate": due,
        "lineItems": [{"description": "X", "quantity": 1, "unitPriceCents": 100, "taxRateBps": 0}]
    }, token=token)
    record("POST /invoices bad client → 404", c == 404, f"code={c}")

    c, b = request("POST", f"{API}/invoices/{inv_id}/send", token=token)
    record("POST /invoices/:id/send → 200", c == 200 and b.get("data", {}).get("status") == "sent", str(b)[:120])

    c, b = request("PATCH", f"{API}/invoices/{inv_id}", {"notes": "fail"}, token=token)
    record("PATCH sent invoice → 400", c == 400, f"code={c}")

    c, b = request("POST", f"{API}/invoices/{inv_id}/payment-link", token=token)
    if c == 200:
        record("POST /invoices/:id/payment-link → 200", True)
    elif c == 400:
        skip("POST /invoices/:id/payment-link", "Stripe not configured or invalid keys")
    else:
        record("POST /invoices/:id/payment-link", False, f"code={c} body={b}")

    # second invoice void from draft
    c, b = request("POST", f"{API}/invoices", {
        "clientId": client_id, "dueDate": due,
        "lineItems": [{"description": "Void me", "quantity": 1, "unitPriceCents": 1000, "taxRateBps": 0}]
    }, token=token)
    inv_void = b.get("data", {}).get("_id", "")
    RESULTS["ids"]["invoiceVoidId"] = inv_void
    c, b = request("POST", f"{API}/invoices/{inv_void}/void", token=token)
    record("POST /invoices/:id/void draft → 200", c == 200 and b.get("data", {}).get("status") == "void", f"code={c}")
    c, b = request("POST", f"{API}/invoices/{inv_void}/void", token=token)
    record("POST /void again → 400", c == 400, f"code={c}")

    c, b = request("POST", f"{API}/invoices/{inv_id}/void", token=token)
    record("POST /void sent invoice → 200", c == 200 and b.get("data", {}).get("status") == "void", f"code={c}")

    c, b = request("GET", f"{API}/invoices/{inv_id}", token=token)
    record("GET /invoices/:id → 200", c == 200, f"code={c}")

    c, b = request("GET", f"{API}/invoices?status=void", token=token)
    record("GET /invoices?status=void → 200", c == 200, f"code={c}")

    c, raw = request("GET", f"{API}/invoices/{inv_void}/pdf", token=token, raw=True)
    record("GET /invoices/:id/pdf → 200", c == 200 and len(raw) > 100, f"code={c} bytes={len(raw)}")

    c, b = request("POST", f"{API}/invoices", {
        "clientId": client_id, "dueDate": due,
        "lineItems": [{"description": "Delete me", "quantity": 1, "unitPriceCents": 100, "taxRateBps": 0}]
    }, token=token)
    inv_del = b.get("data", {}).get("_id", "")
    RESULTS["ids"]["invoiceDeleteId"] = inv_del
    c, b = request("DELETE", f"{API}/invoices/{inv_del}", token=token)
    record("DELETE /invoices/:id → 200", c == 200, f"code={c}")
    c, b = request("GET", f"{API}/invoices/{inv_del}", token=token)
    record("GET deleted invoice → 404", c == 404, f"code={c}")

    # SOFT DELETE client & product
    print("\n## Soft delete")
    c, b = request("DELETE", f"{API}/products/{product_id}", token=token)
    record("DELETE /products/:id → 200", c == 200, f"code={c}")
    c, b = request("GET", f"{API}/products/{product_id}", token=token)
    record("GET deleted product → 404", c == 404, f"code={c}")

    c, b = request("DELETE", f"{API}/clients/{client_id}", token=token)
    record("DELETE /clients/:id → 200", c == 200, f"code={c}")
    c, b = request("GET", f"{API}/clients/{client_id}", token=token)
    record("GET deleted client → 404", c == 404, f"code={c}")

    # PAYMENTS
    print("\n## Payments")
    c, b = request("POST", f"{API}/payments/webhook", {})
    record("POST /payments/webhook no sig → 400", c == 400, f"code={c}")

    # AUTH GOOGLE
    print("\n## OAuth")
    try:
        req = urllib.request.Request(f"{API}/auth/google", method="GET")
        OPENER.open(req, timeout=10)
        record("GET /auth/google", False, "expected redirect or 404")
    except urllib.error.HTTPError as e:
        record("GET /auth/google → 404 or 302", e.code in (302, 404), f"code={e.code}")

    # LOGOUT
    print("\n## Logout")
    c, b = request("POST", f"{API}/auth/logout", token=token)
    record("POST /auth/logout → 200", c == 200, f"code={c}")

    out = ROOT / "backend/scripts/.full-test-results.json"
    out.write_text(json.dumps(RESULTS, indent=2))
    print(f"\n=== HTTP SUMMARY: {RESULTS['pass']} pass, {RESULTS['fail']} fail, {RESULTS['skip']} skip ===")
    print(f"IDs written to {out}")
    return 0 if RESULTS["fail"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
