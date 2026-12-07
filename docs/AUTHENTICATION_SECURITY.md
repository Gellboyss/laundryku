# Authentication Security

## Access Tokens

- 15-minute default access lifetime.
- HS256 restricted.
- Issuer and audience enforced.
- Membership and user status revalidated server-side.
- Access tokens remain in frontend memory.

## Refresh Tokens

- Refresh secret is random and not stored as plaintext.
- Only SHA-256 hashes are stored.
- Every refresh consumes and rotates the family token.
- Reuse revokes all active family tokens.
- Logout revokes one family.
- Logout-all revokes all user families.

## Cookies

- Refresh cookie: HttpOnly.
- Production Secure flag: enabled.
- SameSite: Strict.
- Cookie path: `/api/v1/auth`.
- CSRF cookie: readable by JavaScript.
- State-changing cookie-authenticated requests require matching `X-CSRF-Token`.

## Cross-Origin Deployment

Same-origin is preferred. Separate frontend/backend origins require:

- exact CORS origin allowlisting;
- HTTPS on both origins;
- matching cookie domain policy;
- CSRF origin and cookie testing;
- `SameSite=None` only when Strict cannot satisfy topology and Secure is mandatory.

## Login Protection

- IP/email login rate limiter.
- IP/email recovery limiter.
- Refresh IP limiter.
- Maximum 5 database failed-login attempts before a 15-minute lockout.
- Generic invalid credential response.

## Password Recovery

Password reset request and reset endpoints exist. A real email/SMS provider, signed delivery, and user notification are not yet connected.
