# Multi-Tenant Strategy

## 1. Model

The proposed tenant model is shared-database and shared-schema isolation with explicit tenant scoping.

Advantages:

- simpler MySQL operations and migrations;
- efficient MVP infrastructure;
- centralized reporting;
- consistent backup and recovery;
- lower operational cost.

Risks:

- omitted tenant predicates can expose cross-tenant data;
- tenant-specific growth can create hot-table concerns;
- database role and schema recovery must remain tenant-safe.

## 2. Authority Chain

For each authenticated request:

1. verify access token;
2. resolve user account;
3. verify active tenant membership;
4. derive tenant ID;
5. resolve role and permission set;
6. resolve outlet assignments;
7. establish tenant context;
8. authorize the route and target outlet.

The client must never determine tenant identity with a trusted `tenantId` field.

## 3. Database Rules

Every tenant-owned record will include `tenantId` directly or attach to a tenant-owned parent that cannot cross tenant boundaries.

Core entities are tenant-owned:

- users and memberships;
- outlets;
- customers;
- services;
- orders;
- operations;
- payments;
- inventory;
- purchases;
- finance;
- CRM;
- subscriptions.

MySQL foreign keys must prevent invalid tenant-parent relationships where possible. Composite foreign keys or application checks must enforce tenant consistency when an entity has multiple tenant-owned parents.

## 4. Query Rules

Every list and mutation must include tenant scope:

```text
tenantId + entityId
tenantId + outletId
tenantId + customerId
tenantId + orderId
```

A repository or Prisma extension should require a tenant context for tenant-owned entities. Missing tenant context must fail closed.

## 5. Outlet Restrictions

Outlet roles are limited by membership assignments:

- tenant-wide roles may access permitted tenant-wide resources;
- outlet-scoped roles may access only assigned outlets;
- order and payment routes require outlet authorization;
- report endpoints apply outlet filtering only within assigned scopes;
- a cross-outlet request returns `404` or `403` without data leakage.

## 6. Sensitive Mutations

Transactions must include tenant and outlet checks as part of the mutation. The same transaction should:

- verify the target tenant;
- verify authorized outlet scope;
- perform the mutation;
- create audit history;
- commit once.

## 7. Preventing Cross-Tenant IDs

The API must reject or deny references to resources belonging to another tenant. Error responses must not distinguish a foreign record from a missing record unless explicitly safe.

Prisma relations must not allow a tenant to link customers, services, or outlets from another tenant.

## 8. Tests

Required isolation tests:

- user A cannot list tenant B customers;
- user A cannot fetch tenant B order by ID;
- user A cannot mutate tenant B payment;
- outlet A cannot access outlet B order;
- tenant report query cannot include another tenant;
- cross-tenant foreign-key or service references are rejected;
- tenant context omission fails closed.
