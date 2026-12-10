# Live ERP Integration & End-to-End Verification Report

## 1. Overview

This document records the live integration and end-to-end verification of LaundryKu ERP.

The objective was to verify that the implemented application works with a real MariaDB database, including authentication, business workflows, payment processing, reporting, and security controls.

All tests classified as live integration tests were performed against the actual local backend and MariaDB database. No mocked API responses were used for these tests.

**Overall result:** Core business workflows successfully verified, with several remaining integration issues documented below.

---

## 2. Environment

| Component | Environment |
|---|---|
| Operating System | Windows |
| Backend | Node.js, Express.js |
| Frontend | React, Vite |
| ORM | Prisma |
| Database | MariaDB / MySQL |
| Database Environment | XAMPP |
| Database Host | 127.0.0.1:3306 |
| Database Name | `laundryku` |
| Backend URL | `http://127.0.0.1:3000` |
| Frontend URL | `http://localhost:5173` |
| Docker | Unavailable in the test environment |

Existing local database configuration was reused without changing credentials.

No database reset or destructive cleanup was performed.

### Environment Notes

- PowerShell execution policy prevented direct execution of `npm.ps1`.
- The `.cmd` alternatives (`npm.cmd` and `npx.cmd`) were used instead.
- Docker was unavailable because the Docker command was not installed or accessible in the environment.

---

## 3. Startup and Migration Verification

| Test | Classification | Actual Result |
|---|---|---|
| Backend build | PASS | Backend build completed successfully. |
| Frontend build | PASS | Frontend build completed successfully. |
| Start MariaDB | PASS | XAMPP MariaDB started and port 3306 accepted connections. |
| Start backend | PASS | Express API successfully listened on port 3000. |
| Start frontend | PASS | Vite served the frontend on port 5173. |
| Health endpoint | PASS | `GET /api/v1/health` returned HTTP 200 with `status: ok`. |
| Readiness endpoint | PASS | `GET /api/v1/ready` returned HTTP 200 with `database: connected`. |
| Pending migrations | FAIL | Prisma migration deployment was blocked by an existing migration history mismatch and a failed compatibility migration. |

### Migration Issues

Prisma reported the following migration inconsistencies:

- Last common migration: `20261206230000_integrity_hardening`.
- The database contains a migration named `20261206155207_version1` that does not correspond to any local migration file.
- Pending local migration: `20261206240000_final_foundation`.
- Applying `20261206212600_version1` failed with MariaDB error 1091:

```text
Can't DROP FOREIGN KEY FinanceEntry_outletId_fkey; check that it exists
```

The failed migration remained recorded with an error in the `_prisma_migrations` table.

No migration history was manually modified, and no database reset was performed.

---

## 4. Live Business Workflow Verification

An isolated QA tenant and test records were used for the business workflow.

Production customer records were not used.

### Test Data

| Entity | Reference |
|---|---|
| Tenant | `<TEST_TENANT_ID>` |
| Outlet | `<TEST_OUTLET_ID>` |
| Customer | `<TEST_CUSTOMER_ID>` |
| Service | `<TEST_SERVICE_ID>` |
| Order | `<TEST_ORDER_ID>` |
| Order Number | `<TEST_ORDER_NUMBER>` |

### Workflow Results

| Test | Classification | Actual Result |
|---|---|---|
| Register test user | PASS | Test user registered successfully through the live API. |
| Authenticate test user | PASS | Login succeeded through the live API and browser. |
| Select tenant and outlet | PASS | Tenant and outlet were selected through the live UI/API. |
| Create customer | PASS | Isolated customer successfully created in MariaDB. |
| Create laundry service | PASS | Test service created with a price of IDR 50,000. |
| Create order | PASS | Order containing two service items was created with a total of IDR 100,000. |
| Verify order in database | PASS | MariaDB confirmed the order total and payment records. |
| Record partial payment | PASS | IDR 40,000 payment successfully recorded. |
| Verify remaining balance | PASS | Outstanding balance correctly calculated as IDR 60,000. |
| Record remaining payment | PASS | Additional IDR 60,000 payment successfully recorded. |
| Verify full payment | PASS | Total confirmed payments reached IDR 100,000. |
| Change production status | PASS | `ORDER_RECEIVED` transitioned to `SORTING`. |
| Invalid status transition | PASS | Direct `SORTING` to `DRYING` transition rejected with HTTP 409. |
| Verify order history | PASS | MariaDB contained the corresponding status history entry. |
| Open reports page | PASS | Browser displayed the live report data. |
| Reconcile report values | PASS | Report values matched the underlying database records. |
| Browser login and dashboard | PASS | Login redirected to the dashboard successfully. |
| Browser reports page | PASS | Live aggregated values displayed correctly. |
| Browser logout | PASS | Logout redirected the user to `/login`. |

---

## 5. Database Verification

The order was independently verified against the live MariaDB database.

### Order Summary

| Field | Verified Value |
|---|---:|
| Order Total | IDR 100,000 |
| Total Paid | IDR 100,000 |
| Outstanding Balance | IDR 0 |
| Production Status | `SORTING` |
| Record Version | 3 |

### Confirmed Payments

| Payment | Amount | Result |
|---|---:|---|
| First payment | IDR 40,000 | CONFIRMED |
| Second payment | IDR 60,000 | CONFIRMED |
| Total | IDR 100,000 | CONFIRMED |

Both payments were recorded using separate idempotency keys.

The original idempotency key values and internal payment identifiers have been omitted from this public report.

### Order History

Verified production status transition:

```text
ORDER_RECEIVED -> SORTING
```

The corresponding history record was present in MariaDB.

---

## 6. Security Verification

| Test | Classification | Actual Result |
|---|---|---|
| CSRF protection | PASS | Mutating request without the required CSRF protection returned HTTP 403 with `CSRF_VALIDATION_FAILED`. |
| Tenant isolation: orders | PASS | Tenant B received HTTP 404 when accessing Tenant A order resources. |
| Tenant isolation: payments | PASS | Tenant B could not access Tenant A payment resources. |
| Unauthorized outlet access | PASS | Cross-tenant outlet access returned HTTP 403. |
| Unauthorized customer access | PASS | Cross-tenant customer binding was rejected with HTTP 403. |
| Cross-tenant reports | PASS | Tenant B received its own zero-value report data without Tenant A information. |
| Logout invalidates refresh session | PASS | Subsequent refresh request returned HTTP 401 because the refresh token was no longer available. |
| Refresh token rotation | PASS | A live refresh request issued a new access token and replaced the refresh cookie. |
| Refresh token reuse detection | BLOCKED | The old refresh cookie could not be reliably replayed using the available PowerShell cookie harness. |
| Unauthorized role operations | NOT TESTED | No isolated limited-role user was assigned for role-specific authorization testing. |

---

## 7. Payment Verification

### Payment Test Results

| Test | Classification | Actual Result |
|---|---|---|
| Partial payment | PASS | IDR 40,000 successfully recorded. |
| Full payment | PASS | Remaining IDR 60,000 successfully recorded. |
| Duplicate idempotency key | PASS | Reusing an idempotency key returned the original payment ID without creating another payment. |
| Concurrent duplicate requests | PASS | Two simultaneous requests using the same idempotency key returned the same payment record. |
| Invalid payment amount | FAIL | Negative and zero payment amounts resulted in HTTP 500 instead of a handled HTTP 422 validation response. |
| Refund request | PASS | A refund request for IDR 10,000 was successfully created with `PENDING` status. |
| Refund approval | PASS | Refund was approved and transitioned to `CONFIRMED`. |
| QRIS/payment gateway | NOT TESTED | No external payment provider sandbox or gateway credentials were configured. |

### Refund Verification

The refund workflow was tested using the live database.

Before refund:

- Order total: IDR 100,000.
- Confirmed payments: IDR 100,000.
- Outstanding balance: IDR 0.

After a refund of IDR 10,000 was approved:

- Order total: IDR 100,000.
- Net paid amount: IDR 90,000.
- Outstanding balance: IDR 10,000.

The resulting values were verified against the live database.

**Note:** This verification covers the application's internal refund workflow. It does not establish integration with an external payment gateway.

---

## 8. Reporting Verification

The reports page was opened through the actual browser frontend.

The displayed report values were reconciled with the corresponding live MariaDB records.

### Verified Report Values

| Metric | Expected / Verified Value |
|---|---:|
| Total Orders | 1 |
| Revenue | IDR 100,000 |
| Confirmed Payments | IDR 100,000 |
| Outstanding Balance | IDR 0 |

The values matched the order and payment records at the time of verification, before the refund approval.

A browser screenshot of the live reports page was captured during testing.

### Reporting Limitations

The current reporting implementation provides aggregate summary information.

The following capabilities were not verified or were not yet implemented:

- Date-range filtering.
- Revenue trends and historical charts.
- Detailed transaction reports.
- Report export functionality.

---

## 9. Identified Integration Gaps

The following issues remain open after verification.

### 9.1 Database Migration Inconsistency

The local Prisma migration history does not fully match the existing database migration history.

A compatibility migration also failed because an expected foreign key was not present.

This prevents safe completion of the pending migration deployment.

### 9.2 Invalid Payment Validation

Negative and zero payment amounts currently produce HTTP 500 instead of a handled HTTP 422 validation response.

This should be corrected to return a predictable client-side validation error.

### 9.3 Tenant Owner Outlet Assignment

Newly registered tenant owners do not appear to have assigned outlet IDs.

Customer creation with an explicit `outletId` rejects that outlet as outside the owner's scope.

The tested core workflow avoided this issue by creating the customer without an outlet binding.

### 9.4 Cross-Tenant Report Response

Cross-tenant report requests using an outlet ID belonging to another tenant return a zero-value report.

Although no cross-tenant data leakage was observed, an explicit HTTP 403 authorization response may be more appropriate.

### 9.5 Reporting Limitations

The current reporting implementation provides aggregate summaries only.

Date filtering, trends, exports, and detailed transaction reporting remain outstanding.

### 9.6 Refresh Token Reuse Detection

Refresh token rotation was verified.

However, replaying the previous refresh token could not be reliably tested using the available PowerShell cookie harness.

Reuse detection therefore remains BLOCKED rather than being classified as PASS.

### 9.7 External Payment Gateway

No external QRIS or payment provider sandbox was configured.

Consequently, external payment processing has not been verified.

---

## 10. Overall Result

The live verification confirms that LaundryKu ERP successfully supports the tested core business workflows using a real MariaDB database.

The following capabilities were successfully verified:

- Browser authentication and dashboard access.
- Customer and service creation.
- Order creation and database persistence.
- Partial and full payment recording.
- Payment balance calculation.
- Production status transitions and history.
- Financial report reconciliation.
- CSRF protection.
- Cross-tenant data isolation.
- Payment idempotency.
- Concurrent duplicate payment handling.
- Refund request and approval.
- Refresh token rotation and logout invalidation.

However, several issues remain unresolved, particularly the existing database migration mismatch and invalid payment validation returning HTTP 500.

Some security scenarios also require additional verification.

**Final Assessment:**

LaundryKu ERP has demonstrated working live integration for its tested core business workflows. However, the remaining migration and validation issues prevent a production-readiness claim.

This report reflects the actual test results and limitations observed during the verification process.

The application remains under active development.

---

## 11. Test Classification Reference

| Classification | Meaning |
|---|---|
| PASS | Successfully verified against a live database or actual application environment. |
| FAIL | Test was executed but the expected result was not achieved. |
| BLOCKED | Test could not be completed due to an environmental or technical limitation. |
| NOT TESTED | Test was not attempted. |

**Report Scope:** Local development environment and isolated QA data.

**External integrations:** No external QRIS or payment gateway sandbox was tested.

**Production readiness:** Not established by this verification.