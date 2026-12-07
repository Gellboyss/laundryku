# Tenant Isolation Test Report

Date: 2026-12-06

## Test Tenants

- Tenant A: Foundation Company A, Outlet A, Customer A, Order A.
- Tenant B: Foundation Company B, Outlet B, Customer B, Order B.
- Both entities were created in isolated MySQL/MariaDB test databases.

## Passed Tests

| Scenario | Result |
|---|---|
| A customer list excludes Tenant B | Passed |
| A cannot update B customer | Passed |
| `tenantId` and `outletId` payload manipulation is ignored or denied | Passed |
| A order list excludes B orders | Passed |
| A cannot retrieve B payments | Passed |
| A cannot access B inventory | Passed |
| Unauthorized user cannot update tenant settings | Passed |
| B outlet access is denied from Tenant A | Passed |
| Disabled user login is denied | Passed |
| Invalid login credentials are denied | Passed |

## Centralized Scoping

Tenant context remains server-derived from the authenticated membership.

Routes use explicit `tenantId` predicates for:

- customers;
- outlets;
- services;
- orders;
- payments;
- inventory;
- reporting;
- purchasing;
- finance;
- CRM;
- subscriptions.

## Known Remaining Weaknesses

- No central Prisma extension/repository prevents every future query from omitting tenant scope.
- Composite foreign-key constraints do not exist for every cross-table tenant relationship.
- Tenant-wide platform super-admin behavior is not fully implemented.
- Cross-tenant supplier and purchasing tests are included in the architecture but must be expanded to every supplier/purchase mutation.
- Cross-tenant report tests should include every report endpoint, not only the summary endpoint.
