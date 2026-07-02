# Auth & Users API — Status Codes & Scenarios

Detailed error reference for authentication and user endpoints.

---

## POST /auth/register

### Success — 201

```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "6a469c826f98870bf2fa1af7",
      "email": "user@example.com",
      "name": "Jane Doe",
      "role": "owner",
      "createdAt": "2026-07-02T17:14:42.154Z",
      "updatedAt": "2026-07-02T17:14:42.154Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Cookie set:** `refreshToken` (HttpOnly, path `/api/v1/auth`, 7 days)

### Error scenarios

| Scenario | HTTP | Code | Example |
|----------|------|------|---------|
| Email already registered | 409 | `CONFLICT` | An account with this email already exists |
| Invalid email format | 400 | `VALIDATION_ERROR` | `fields.email: Invalid email` |
| Password under 8 chars | 400 | `VALIDATION_ERROR` | `fields.password: Must be at least 8 characters` |
| Missing email | 400 | `VALIDATION_ERROR` | `fields.email: Required` |
| Too many requests | 429 | — | Rate limit (auth routes) |

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "An account with this email already exists"
  }
}
```

---

## POST /auth/login

### Success — 200

Same shape as register (user + accessToken + refresh cookie).

### Error scenarios

| Scenario | HTTP | Code | Message |
|----------|------|------|---------|
| Wrong password | 401 | `UNAUTHORIZED` | Invalid email or password |
| Unknown email | 401 | `UNAUTHORIZED` | Invalid email or password |
| Google-only account | 401 | `UNAUTHORIZED` | Invalid email or password |
| 5 failed attempts | 429 | `ACCOUNT_LOCKED` | Account temporarily locked. Try again later. |
| Empty password | 400 | `VALIDATION_ERROR` | fields.password |

**Note:** Wrong email and wrong password return the same message (prevents email enumeration).

---

## POST /auth/refresh

### Success — 200

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJ...",
    "user": { "_id": "...", "email": "...", "role": "owner" }
  }
}
```

New refresh cookie issued (rotation).

### Error scenarios

| Scenario | HTTP | Code | Message |
|----------|------|------|---------|
| No refresh cookie | 401 | `REFRESH_TOKEN_INVALID` | Refresh token missing |
| Expired refresh token | 401 | `REFRESH_TOKEN_INVALID` | Invalid refresh token |
| User deleted | 401 | `REFRESH_TOKEN_INVALID` | Invalid refresh token |
| Reused refresh token | 401 | `REFRESH_TOKEN_INVALID` | Refresh token reuse detected |

**Reuse detection:** If a refresh token is used twice, all refresh tokens for that user are revoked (security breach response).

**Postman/curl:** Send cookies with request (`credentials: include` in fetch).

---

## POST /auth/logout

### Success — 200

```json
{ "success": true, "data": { "message": "Logged out" } }
```

### Error scenarios

| Scenario | HTTP | Code |
|----------|------|------|
| No Bearer token | 401 | `UNAUTHORIZED` |
| Expired access token | 401 | `TOKEN_EXPIRED` |
| Invalid access token | 401 | `TOKEN_INVALID` |

---

## Access token errors (all protected routes)

Any route with `requireAuth` returns:

| Scenario | HTTP | Code | Message |
|----------|------|------|---------|
| Header missing | 401 | `UNAUTHORIZED` | Authentication required |
| Header not `Bearer ...` | 401 | `UNAUTHORIZED` | Authentication required |
| Token expired (15m default) | 401 | `TOKEN_EXPIRED` | Access token expired |
| Token tampered | 401 | `TOKEN_INVALID` | Invalid access token |

**Fix:** Call `POST /auth/refresh` with cookie, or login again.

---

## GET /users/me

### Success — 200

```json
{
  "success": true,
  "data": {
    "_id": "...",
    "email": "user@example.com",
    "name": "Jane",
    "role": "owner",
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

### Error scenarios

| Scenario | HTTP | Code |
|----------|------|------|
| Valid session | 200 | — |
| No token | 401 | `UNAUTHORIZED` |
| Account soft-deleted | 404 | `NOT_FOUND` |

---

## GET /users/me/export

### Success — 200

Returns user document minus `passwordHash` and `refreshTokens`.

### Error scenarios

| Scenario | HTTP | Code |
|----------|------|------|
| Export success | 200 | — |
| User not found | 404 | `NOT_FOUND` |
| Not authenticated | 401 | `UNAUTHORIZED` |

---

## DELETE /users/me

### Request

```json
{ "confirmText": "DELETE MY ACCOUNT" }
```

Exact match required (case-sensitive).

### Success — 200

```json
{ "success": true, "data": { "message": "Account scheduled for deletion" } }
```

Side effects: `isDeleted: true`, email anonymized, all refresh tokens cleared.

### Error scenarios

| Scenario | HTTP | Code | Message |
|----------|------|------|---------|
| Confirmed delete | 200 | — | — |
| Wrong confirm text | 400 | `CONFIRM_TEXT_MISMATCH` | Confirmation text does not match |
| Typo in confirm | 400 | `CONFIRM_TEXT_MISMATCH` | Confirmation text does not match |
| Missing body field | 400 | `VALIDATION_ERROR` | fields.confirmText |
| Not authenticated | 401 | `UNAUTHORIZED` | — |

---

## Frontend auth flow (recommended)

```
1. Login/Register → store accessToken (memory)
2. On 401 TOKEN_EXPIRED → POST /auth/refresh (with credentials)
3. On refresh success → retry original request
4. On REFRESH_TOKEN_INVALID → redirect to login
5. Logout → POST /auth/logout + clear local token
```

Access token lifetime: `JWT_ACCESS_EXPIRES_IN` (default `15m`).

Refresh token lifetime: `JWT_REFRESH_EXPIRES_IN` (default `7d`).
