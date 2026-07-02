# Invoizmo API — Quick reference

Base: `http://localhost:<PORT>/api/v1`  
Auth header: `Authorization: Bearer <accessToken>`

## Auth bodies

**Register**
```json
{ "email": "user@example.com", "password": "password123", "name": "Name" }
```

**Login**
```json
{ "email": "user@example.com", "password": "password123" }
```

## Client

```json
{
  "name": "Acme Corp",
  "email": "billing@acme.com",
  "phone": "+1-555-0100",
  "address": { "line1": "123 Main St", "city": "Austin", "state": "TX", "postalCode": "78701", "country": "US" }
}
```

## Product

```json
{
  "name": "Consulting Hour",
  "description": "Hourly consulting",
  "unitPriceCents": 15000,
  "currency": "usd",
  "taxRateBps": 0
}
```

`unitPriceCents` = price in cents (15000 = $150.00). `taxRateBps` = basis points (800 = 8%).

## Invoice

```json
{
  "clientId": "<clientId>",
  "dueDate": "2026-08-01",
  "lineItems": [
    {
      "productId": "<productId>",
      "description": "Consulting Hour",
      "quantity": 2,
      "unitPriceCents": 15000,
      "taxRateBps": 0
    }
  ],
  "notes": "Thank you for your business"
}
```

## Status codes

| Code | Meaning |
|------|---------|
| 200 | OK |
| 201 | Created |
| 401 | Missing/invalid token or bad login |
| 404 | Not found (includes wrong owner — no 403) |
| 409 | Conflict (e.g. email exists) |
| 422 | Validation error |

Full docs: `docs/API.md`
