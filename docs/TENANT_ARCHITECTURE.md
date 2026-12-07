# Tenant Architecture

## Context Source

Tenant context originates only from:

1. verified JWT claims;
2. active TenantMembership;
3. active user status;
4. active tenant status;
5. assigned outlet memberships.

Client-supplied `tenantId` values are never trusted.

## Repository Pattern

The implementation uses explicit tenant-scoped service functions and route predicates. Shared helpers provide:

- `tenantContext`;
- `assertOutlet`;
- `assertTenantOutlet`.

Centralized scope should grow around query wrappers only after every Prisma operation type is verified. A global Prisma extension was not introduced because nested writes, raw SQL, transactions, and aggregate operations require explicit testing.

## Required Query Pattern

All tenant-owned queries include `tenantId`.

Writes include tenant and outlet verification before mutation.

Sensitive operations run in transactions and recheck target relationships.

## Outlet Restrictions

When a membership has assigned outlets:

- outlet-scoped reads and mutations require the outlet ID in `authContext.outletIds`;
- cross-outlet references are denied;
- tenant-wide roles may be configured separately but must still pass tenant ownership checks.

## Composite Constraints

Tenant-aware unique indexes were added for tenant-owned entity identities. Direct foreign keys remain the primary database constraint.

Composite tenant foreign keys were not applied because MariaDB rejected nullable and direct/composite FK combinations in the isolated migration verification. Application-level validation remains required until a verified schema design is used.
