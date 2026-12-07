# Frontend API Mapping

The mappings below were checked against the existing Express routers and schemas. All calls use the shared frontend API client (`credentials: include`, in-memory bearer token, CSRF header for mutating requests, single-flight refresh, and one retry after `401`). Tenant identity is resolved by the backend from the authenticated membership; the UI never sends a tenant ID.

## Authentication and workspace

| UI operation | Method and route | Backend contract / permission |
|---|---|---|
| Sign in | `POST /api/v1/auth/login` | `email`, `password`, optional `tenantSlug`; returns access token and sets refresh/CSRF cookies. Multiple memberships require tenant selection. |
| Restore / load identity | `GET /api/v1/auth/me` | Returns user, tenant, roles, permissions, and assigned outlet IDs. Requires bearer authentication. |
| Refresh | `POST /api/v1/auth/refresh` | Refresh cookie plus CSRF header; rotates the cookie and returns a new access token. |
| Logout | `POST /api/v1/auth/logout` | Revokes the refresh-token family and clears the refresh cookie. |
| Register company | `POST /api/v1/auth/register-company` | Existing public registration schema; after success the user is returned to sign-in. |
| Outlet selector | `GET /api/v1/outlets` | Requires `outlet:manage`; the frontend filters the tenant response to assigned outlet IDs when present. A denied request is surfaced and the selector remains unavailable. |

## Core operations

| UI operation | Method and route | Request / response details |
|---|---|---|
| Customer search/list | `GET /api/v1/customers?search=...` | Requires `customer:manage`; server searches name/phone and returns at most 100 active tenant customers. |
| Create customer | `POST /api/v1/customers` | `fullName`, `phone`, optional `email`, `notes`, `outletId`, `code`; returns the created customer. The UI omits optional outlet assignment. |
| Edit customer | `PATCH /api/v1/customers/:customerId` | Partial customer schema; backend scopes the target to authenticated tenant. |
| Service list | `GET /api/v1/services` | Requires `service:manage`; returns active tenant service definitions. |
| Create service | `POST /api/v1/services` | `code`, `name`, `pricingMode` (`WEIGHT` or `ITEM`), `unitPrice`, `minimumWeight`, `estimatedMinutes`, `isAvailable`. |
| Edit service | `PATCH /api/v1/services/:serviceId` | Partial service schema; backend scopes the target to authenticated tenant. |
| Order list | `GET /api/v1/orders?outletId=...` | Requires `order:manage`; returns at most 100 scoped orders with customer, outlet, and service lines. |
| Create order | `POST /api/v1/orders` | `outletId`, `customerId`, `lines[{serviceId, quantity, weight}]`, optional `discountAmount`, `additionalChargeAmount`, `taxAmount`, `notes`. Prices, snapshots, totals, and outstanding amount are calculated by the backend. |
| Transition order | `POST /api/v1/orders/:orderId/transitions` | `status`, optional notes, `expectedVersion`; only backend-defined transitions are allowed. |
| List order payments | `GET /api/v1/payments/orders/:orderId` | Requires `payment:manage`; returns payment rows and their refund relations. |
| Initiate payment | `POST /api/v1/payments/orders/:orderId` | Positive `amount`, `method` (`CASH`, `BANK_TRANSFER`, `QRIS`), optional reference and idempotency key. Creates a pending payment. |
| Confirm payment | `POST /api/v1/payments/:paymentId/confirm` | Requires `payment:manage`; backend provider confirmation and transactional balance update change the payment to confirmed. |
| Summary dashboard/report | `GET /api/v1/reports/summary?outletId=...` | Requires `report:view`; returns total orders, average order value, confirmed payments, outstanding payments, and revenue. |

## Workflow constraints reflected in the UI

- Order service lines support weight or item quantity according to the selected backend service's `pricingMode`.
- The order preview is explicitly an estimate using the base service price; the backend may apply an outlet price override and calculates the committed total.
- The order UI exposes transitions defined by the backend (`ORDER_RECEIVED`, `SORTING`, `WASHING`, `DRYING`, `IRONING`, `QUALITY_CONTROL`, `PACKAGING`, `READY_FOR_PICKUP`, `COMPLETED`, `CANCELLED`). The server remains the source of truth and receives `expectedVersion`.
- Payment initiation does not update the order's paid balance. The UI requires a separate explicit confirmation action and displays pending/confirmed status.
- Money is displayed in Indonesian Rupiah; timestamps use the Indonesian locale.

## Backend capabilities not yet mapped to a UI

The backend has no customer/service delete endpoint, no dedicated customer/service/order detail read route, no order status-history read route, and no invoice document endpoint. Order detail is therefore rendered from the scoped order-list payload; customer detail is rendered from the customer list. The print action formats a local order summary only.

Other real API families exist for inventory, purchasing, finance, CRM, subscriptions, and tenant/outlet administration. Their full workflows are not included in this frontend iteration. Reports currently expose only the summary route; date-range filtering, exports, trend data, and profit/loss reporting are unavailable. The manual payment provider is not an external payment gateway integration.
