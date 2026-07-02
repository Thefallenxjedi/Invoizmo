# Invoice API — Status Codes & Scenarios

Detailed reference for invoice endpoints, status transitions, and every error case.

**Base:** `POST/GET/PATCH/DELETE /api/v1/invoices` (all require `Authorization: Bearer <token>`)

---

## Status lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft: POST /invoices
    draft --> draft: PATCH (edit)
    draft --> sent: POST /send
    draft --> void: POST /void
    draft --> deleted: DELETE
    sent --> overdue: Cron
    sent --> paid: Stripe webhook
    sent --> void: POST /void
    overdue --> paid: Stripe webhook
    overdue --> void: POST /void
    paid --> [*]: terminal
    void --> [*]: terminal
    deleted --> [*]: soft deleted
```

### Business terms → API mapping

| What you mean | API action | Endpoint |
|---------------|------------|----------|
| Create invoice | Create draft | `POST /invoices` |
| Change / edit invoice | Update draft | `PATCH /invoices/:id` |
| Approve & send to client | Send email + PDF | `POST /invoices/:id/send` |
| Discard / cancel | Void invoice | `POST /invoices/:id/void` |
| Remove from list | Soft delete | `DELETE /invoices/:id` |
| Client paid | Automatic | Stripe webhook → `paid` |
| Past due | Automatic | Cron → `overdue` |

---

## POST /invoices — Create draft

**Success — 201**

```json
{
  "success": true,
  "data": {
    "_id": "6a469dc56f98870bf2fa1afe",
    "invoiceNumber": "INV-00001",
    "status": "draft",
    "clientId": "...",
    "clientName": "Acme Corp",
    "clientEmail": "billing@acme.com",
    "subtotalCents": 30000,
    "taxCents": 2400,
    "totalCents": 32400,
    "currency": "usd",
    "issueDate": "2026-07-02T00:00:00.000Z",
    "dueDate": "2026-07-31T00:00:00.000Z",
    "lineItems": [
      {
        "description": "Consulting",
        "quantity": 2,
        "unitPriceCents": 15000,
        "taxRateBps": 800,
        "lineTotalCents": 32400
      }
    ]
  }
}
```

### Error scenarios

| # | Scenario | HTTP | Code | Example response |
|---|----------|------|------|------------------|
| 1 | Missing auth | 401 | `UNAUTHORIZED` | `Authentication required` |
| 2 | Invalid `clientId` format | 400 | `VALIDATION_ERROR` | `fields.clientId: Invalid client id` |
| 3 | Client belongs to another user | 404 | `NOT_FOUND` | `Client not found` |
| 4 | Client soft-deleted | 404 | `NOT_FOUND` | `Client not found` |
| 5 | Empty `lineItems` | 400 | `VALIDATION_ERROR` | `fields.lineItems: Array must contain at least 1 element` |
| 6 | Invalid `productId` in line item | 400 | `INVALID_REQUEST` | `Product 507f... not found` |
| 7 | Missing `dueDate` | 400 | `VALIDATION_ERROR` | `fields.dueDate: Required` |
| 8 | Negative quantity | 400 | `VALIDATION_ERROR` | `fields.lineItems.0.quantity` |

**Example error (validation):**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "fields": {
      "unitPriceCents": ["Invalid input: expected number, received undefined"]
    }
  }
}
```

**Example error (product not found):**

```json
{
  "success": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Product 507f1f77bcf86cd799439099 not found"
  }
}
```

---

## PATCH /invoices/:id — Edit draft only

Allowed only when `status === "draft"`.

**Success — 200** — Returns updated invoice (still `draft`).

### Error scenarios

| # | Scenario | HTTP | Code | Message |
|---|----------|------|------|---------|
| 1 | Invoice is `sent` | 400 | `INVALID_REQUEST` | Only draft invoices can be updated |
| 2 | Invoice is `paid` | 400 | `INVALID_REQUEST` | Only draft invoices can be updated |
| 3 | Invoice is `overdue` | 400 | `INVALID_REQUEST` | Only draft invoices can be updated |
| 4 | Invoice is `void` | 400 | `INVALID_REQUEST` | Only draft invoices can be updated |
| 5 | Invoice not found | 404 | `NOT_FOUND` | Resource not found |
| 6 | Wrong owner | 404 | `NOT_FOUND` | Resource not found |
| 7 | Invalid new `clientId` | 404 | `NOT_FOUND` | Client not found |

---

## POST /invoices/:id/send — Approve & send

Transitions: `draft` → `sent`

Side effects:
- Generates PDF
- Sends email to `clientEmail` (skipped if SMTP not configured — still marks sent)
- Sets `sentAt` timestamp
- Emits `invoice:updated` socket event

**Success — 200**

```json
{
  "success": true,
  "data": {
    "_id": "...",
    "status": "sent",
    "sentAt": "2026-07-02T12:00:00.000Z"
  }
}
```

### Error scenarios

| # | Scenario | HTTP | Code | Message |
|---|----------|------|------|---------|
| 1 | Invoice already `sent` | 400 | `INVALID_REQUEST` | Only draft invoices can be sent |
| 2 | Invoice is `paid` | 400 | `INVALID_REQUEST` | Only draft invoices can be sent |
| 3 | Invoice is `void` | 400 | `INVALID_REQUEST` | Only draft invoices can be sent |
| 4 | Not found | 404 | `NOT_FOUND` | Resource not found |

---

## POST /invoices/:id/payment-link — Stripe checkout

Allowed when `status` is `sent` or `overdue`.

**Success — 200**

```json
{
  "success": true,
  "data": {
    "url": "https://checkout.stripe.com/c/pay/cs_test_...",
    "sessionId": "cs_test_..."
  }
}
```

If a session already exists, the same URL is returned (idempotent).

### Error scenarios

| # | Scenario | HTTP | Code | Message |
|---|----------|------|------|---------|
| 1 | Invoice is `draft` | 400 | `INVALID_REQUEST` | Payment link only for sent or overdue invoices |
| 2 | Invoice is `paid` | 400 | `INVALID_REQUEST` | Payment link only for sent or overdue invoices |
| 3 | Invoice is `void` | 400 | `INVALID_REQUEST` | Payment link only for sent or overdue invoices |
| 4 | Stripe keys not set | 400 | `INVALID_REQUEST` | Stripe is not configured |
| 5 | Not found | 404 | `NOT_FOUND` | Resource not found |

---

## POST /invoices/:id/void — Discard / cancel

Transitions: `draft` | `sent` | `overdue` → `void`

**Not allowed:** `paid` → `void`, `void` → `void`

**Success — 200**

```json
{
  "success": true,
  "data": {
    "_id": "...",
    "status": "void"
  }
}
```

### Error scenarios

| # | Scenario | HTTP | Code | Message |
|---|----------|------|------|---------|
| 1 | Invoice already paid | 400 | `INVALID_REQUEST` | Paid invoices cannot be voided |
| 2 | Invoice already void | 400 | `INVALID_REQUEST` | Invoice is already void |
| 3 | Not found | 404 | `NOT_FOUND` | Resource not found |

---

## DELETE /invoices/:id — Soft delete

Works on any status (draft, sent, paid, overdue, void). Sets `isDeleted: true`.

**Success — 200**

```json
{
  "success": true,
  "data": { "message": "Invoice deleted" }
}
```

| Scenario | HTTP | Code |
|----------|------|------|
| Deleted | 200 | — |
| Already deleted / not found | 404 | `NOT_FOUND` |

---

## GET /invoices/:id/pdf

**Success — 200** — Binary PDF, headers:

```
Content-Type: application/pdf
Content-Disposition: attachment; filename="INV-00001.pdf"
```

| Scenario | HTTP | Code |
|----------|------|------|
| PDF generated | 200 | — |
| Not found | 404 | `NOT_FOUND` |

---

## GET /invoices — List & filter

**Query parameters**

| Param | Type | Example |
|-------|------|---------|
| `page` | number | `1` |
| `limit` | number | `20` (max 100) |
| `status` | enum | `draft`, `sent`, `paid`, `overdue`, `void` |
| `search` | string | `INV-00001` or client name |

**Success — 200**

```json
{
  "success": true,
  "data": [
    { "_id": "...", "invoiceNumber": "INV-00001", "status": "sent", "totalCents": 32400 }
  ],
  "pagination": { "total": 1, "page": 1, "limit": 20, "totalPages": 1 }
}
```

---

## Automatic status changes (no API call)

### sent → overdue (cron)

Runs on schedule. Finds invoices where `status === "sent"` and `dueDate < now`.

- Sets `status` to `overdue`
- Emits `invoice:overdue` socket event

### sent/overdue → paid (Stripe webhook)

`POST /payments/webhook` receives `checkout.session.completed`.

- Reads `metadata.invoiceId` from session
- Sets `status` to `paid`, `paidAt` timestamp
- Emits `invoice:paid` socket event
- No-op if already `paid` or `void`

---

## End-to-end scenario walkthroughs

### Scenario A: Happy path

| Step | Request | Status after |
|------|---------|--------------|
| 1 | `POST /invoices` | `draft` |
| 2 | `PATCH /invoices/:id` | `draft` (edited) |
| 3 | `POST /invoices/:id/send` | `sent` |
| 4 | `POST /invoices/:id/payment-link` | `sent` (URL returned) |
| 5 | Customer pays | `paid` (webhook) |

### Scenario B: Discard draft

| Step | Request | Status after |
|------|---------|--------------|
| 1 | `POST /invoices` | `draft` |
| 2 | `POST /invoices/:id/void` | `void` |
| 3 | `PATCH /invoices/:id` | **400** — cannot edit void |

### Scenario C: Discard after send

| Step | Request | Status after |
|------|---------|--------------|
| 1 | `POST /invoices/:id/send` | `sent` |
| 2 | `POST /invoices/:id/void` | `void` |
| 3 | `POST /invoices/:id/payment-link` | **400** — void not eligible |

### Scenario D: Cannot void paid

| Step | Request | Result |
|------|---------|--------|
| 1 | Webhook marks `paid` | `paid` |
| 2 | `POST /invoices/:id/void` | **400** — Paid invoices cannot be voided |

### Scenario E: Overdue reminder

| Step | What happens |
|------|--------------|
| 1 | Invoice `sent`, `dueDate` in past |
| 2 | Cron sets `overdue` |
| 3 | Reminder email sent (if SMTP configured, max once per 7 days) |

---

## Request body reference

### Create / update line item

```json
{
  "productId": "507f1f77bcf86cd799439012",
  "description": "Consulting services",
  "quantity": 2,
  "unitPriceCents": 15000,
  "taxRateBps": 800
}
```

When `productId` is provided, server overwrites `description`, `unitPriceCents`, and `taxRateBps` from the product record.

### Full create body

```json
{
  "clientId": "507f1f77bcf86cd799439011",
  "issueDate": "2026-07-01",
  "dueDate": "2026-07-31",
  "notes": "Net 30 payment terms",
  "lineItems": [
    {
      "productId": "507f1f77bcf86cd799439012",
      "description": "Consulting",
      "quantity": 2,
      "unitPriceCents": 15000,
      "taxRateBps": 800
    }
  ]
}
```
