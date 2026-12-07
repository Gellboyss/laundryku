# API Architecture

## 1. Protocol

The API uses REST over HTTPS with JSON request and response bodies.

## 2. Resource Conventions

Use plural resource names and HTTP semantics:

```text
POST   /api/v1/orders
GET    /api/v1/orders
GET    /api/v1/orders/:orderId
PATCH  /api/v1/orders/:orderId
POST   /api/v1/orders/:orderId/transitions
POST   /api/v1/orders/:orderId/payments
```

Tenant IDs must not be included as trusted public path or body authority. The API may expose tenant identifiers only for system-administrator resources after explicit authorization.

## 3. URL Context

Tenant context comes from the authenticated user.

Outlet context comes from:

- an explicit outlet assignment in an allowed route;
- an authenticated membership or role;
- an outlet-specific access check.

Public tenant and outlet registration routes are the only flows that permit client registration input.

## 4. Standard Success Shape

```json
{
  "success": true,
  "data": {},
  "meta": {}
}
```

List responses use:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 100
  }
}
```

## 5. Standard Error Shape

```json
{
  "success": false,
  "error": {
    "code": "ORDER_INVALID_TRANSITION",
    "message": "The requested status transition is not allowed.",
    "details": []
  }
}
```

Validation errors use field paths and stable machine-readable messages. Internal details must not expose SQL, credentials, stack traces, or tenant data.

## 6. HTTP Status Policy

- `200` successful read or update
- `201` successful creation
- `204` successful deletion or logout when no body is needed
- `400` invalid request
- `401` missing or invalid authentication
- `403` authenticated but unauthorized
- `404` resource absent or inaccessible
- `409` state conflict or duplicate operation
- `422` valid request shape with domain validation failure
- `429` rate limited
- `500` unexpected server failure

## 7. Pagination and Filtering

List endpoints support:

- `page`
- `pageSize`
- `sortBy`
- `sortDirection`
- optional outlet and date filters

The server applies tenant scope before filtering or counting.

## 8. Idempotency

Payment, refund, order creation, and transition operations should support an optional client-provided idempotency key.

Idempotency records are tenant-scoped and include operation name, request hash, response status, and expiration. Replay must return the original committed result, not execute a second mutation.

## 9. Request Pipeline

```text
correlation ID
  -> security headers
  -> rate limiting
  -> body limits
  -> authentication
  -> tenant membership resolution
  -> Zod validation
  -> authorization
  -> outlet authorization
  -> controller
  -> application service
  -> transaction
  -> audit
  -> response
```

## 10. Audit Headers

The backend adds or propagates a correlation ID for traceability. Audit records store acting user, tenant, outlet, action, entity, timestamp, and relevant before/after state. Sensitive values are redacted.

## 11. Versioning

Use `/api/v1` for the initial public API. Breaking changes require a new major version. Existing order, payment, and status payloads must remain backward-compatible where practical.
