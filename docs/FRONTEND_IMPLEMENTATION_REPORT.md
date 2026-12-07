# Frontend Implementation Report

## Scope and implementation

The existing React/Vite application has been extended in place. Authentication remains based on the existing backend session design: access tokens live only in module memory, refresh tokens remain in HttpOnly cookies, mutating cookie-authenticated requests carry the CSRF header, and the API client serializes refresh attempts. A protected, responsive workspace now contains Dashboard, Customers, Services & Pricing, Orders, and Reports pages.

The interface uses the backend's `/api/v1` routes and `{ success, data, error }` response shape. It does not create business records locally to imitate successful API operations. Customer and service forms surface backend validation errors. Orders use backend-priced order creation, including server-side totals and the selected outlet. Payment initiation remains pending until an explicit confirmation request is sent.

## Delivery status

| Area | Status | Evidence / boundary |
|---|---|---|
| Workspace navigation, outlet selector, profile/logout, route guard | Implemented; automated frontend tests passed | Navigation only exposes pages for permissions returned by `/auth/me`. The outlet selector is populated from `GET /outlets`; backend permission limits apply. |
| Dashboard | Implemented; automated frontend tests passed | Fetches outlet-scoped report summary and recent orders. Shows independent loading/error states. |
| Customers | Implemented for backend-supported list, search, create, view, and edit | Frontend test verifies POST and subsequent list display against a mocked API contract. Live database/API CRUD was not exercised in this run. |
| Services & Pricing | Implemented for list, create, edit, availability, and tenant-level prices | Backend supports these operations. There is no service delete route or outlet-price management UI. |
| Orders | Implemented for list, client-side search/pagination, multi-line creation, server-priced totals, detail, and supported status transitions | UI tests exercise order creation using a mocked backend contract. Automated browser-to-live-backend verification was not run. |
| Payment recording | Implemented for pending initiation, payment listing, and explicit confirmation | UI tests exercise pending payment and explicit confirmation requests against a mocked contract. Backend confirmation/refund routes were moved to top-level router registration and a route-registration regression test was added. |
| Invoice | Print-ready order summary implemented from API order data | No invoice-generation/download API is present; this is a browser print view, not a persisted invoice document. |
| Reports | Implemented for the single summary endpoint and outlet filter | Date-range, export, trend, profit/loss, and transaction reports are not exposed by the current reporting API. |
| Production history | Current status and backend-supported transitions implemented in order detail | The order list includes current status/version, but there is no dedicated status-history read endpoint. |
| Inventory, suppliers/purchasing, finance, user/role administration, outlet management, company settings | Not implemented in this frontend iteration | Backend route families exist for some of these, but their UI is deliberately deferred to keep the customer-to-order workflow incremental. |

## Verification

- Frontend automated tests: **5 passed**. These verify anonymous sign-in UI, registration-tab UI, login/dashboard API wiring, customer creation, and the customer-to-order-to-payment-confirmation flow against mocked HTTP responses. They do not prove live API/database integration.
- Frontend production build/type check: passed.
- Frontend lint: passed.
- Backend build and lint after the payment-router and outlet-filter changes: passed.
- Backend API foundation test file: **3 passed**, including a regression check that the payment confirmation route is registered before any payment-initiation request.
- Backend full test suite: **not fully executable** in this environment. Eight non-database tests passed; the integration suite could not connect to `localhost:3306` and did not execute its database cases.
- Browser-level end-to-end testing against a running API and MySQL: not run.

## Known limitations and production considerations

- Customer and service APIs do not expose delete operations. The UI does not offer a delete action.
- There is no dedicated customer/service/order detail endpoint. Customer detail is shown from the loaded customer list; order detail is opened from the scoped order-list payload.
- The order list API is capped at 100 records; its UI pagination is client-side over those returned records, not server pagination.
- Service previews use the service's base price. The order API may apply an outlet-specific override, and its committed order total is authoritative.
- The backend uses a `ManualPaymentProvider` that reports confirmation through the configured manual path. No QRIS/bank gateway credentials, callbacks, or external transfer confirmation are configured. The UI does not claim that a gateway transfer occurred.
- A browser print view is not an invoice numbering, storage, or tax-document service.
- The current deployment expects the frontend and `/api` to be same-origin or correctly reverse-proxied. The Vite development proxy targets `http://localhost:3000`; production origin, cookie, CORS, and TLS behavior still need staging verification.
- Backend authorization and tenant scoping remain authoritative. The frontend permission filters are only UX safeguards and do not replace backend checks.

## Assessment

The core customer-to-order workflow is implemented against actual backend routes, and the UI has automated contract-level coverage. It is **not yet fully integration-tested or production-ready**: MySQL-backed tests and browser testing against a running deployment remain outstanding. Continue with live integration verification before expanding the remaining ERP modules.
