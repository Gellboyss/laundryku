# Technical Decisions

## 1. Status

This document records proposed Phase 2 decisions for Phase 1 approval. It does not authorize implementation of Phase 2 before the architecture is approved.

## 2. Proposed Architecture

Use a modular monolith organized by business domain.

```text
backend/
  src/
    modules/
      auth/
      tenants/
      users/
      outlets/
      customers/
      services/
      orders/
      operations/
      payments/
      inventory/
      purchasing/
      finance/
      crm/
      reporting/
      subscriptions/
    shared/
    config/
    infrastructure/

frontend/
  src/
    features/
    components/
    layouts/
    services/
    hooks/
    routes/
    context/
```

The exact folder structure will be finalized after project foundation design.

## 3. Technology Choices

### Frontend

- React
- Vite
- Tailwind CSS
- Component-based UI architecture
- Axios or fetch only after API conventions are approved

### Backend

- Node.js
- Express.js
- REST API
- Zod validation
- JWT access tokens
- Secure refresh-token strategy
- Role and permission authorization
- Prisma ORM

### Database

- MySQL
- Prisma migrations
- MySQL `DECIMAL` for monetary values
- UTC timestamps
- explicit enums or string-controlled status values

### Supporting Services

- Redis only when caching or background processing is required.
- Object storage for future uploaded documents.
- WhatsApp integration behind an adapter interface.
- QRIS through a provider adapter.

## 4. Multi-Tenancy Decision

Use a shared database and shared schema with explicit tenant isolation.

Proposed strategy:

- tenant-owned records include `tenantId`;
- tenant context is resolved from authenticated membership;
- API handlers and services pass tenant context explicitly;
- Prisma queries include tenant scope;
- outlet-scoped operations include `outletId`;
- sensitive mutations run in transactions;
- cross-tenant access is tested at service and API levels.

Schema-enforced isolation alone is not sufficient for relational MySQL. Application scoping must be mandatory and consistent.

The implementation should use a tenant context guard or repository/query helper to reduce omissions. It must not allow route-level `tenantId` query parameters to override authentication.

## 5. Identity and Access Decision

Use:

- short-lived JWT access tokens;
- refresh tokens with server-side tracking or revocation;
- secure password hashing;
- permission checks on backend routes and services;
- role-permission mapping;
- explicit active and suspended account states.

Cookie versus bearer storage will be finalized in the security architecture phase. Both approaches require CSRF and XSS threat analysis.

## 6. Financial Decision

- use integer minor units or Prisma `Decimal`, with consistent precision;
- never use JavaScript floating point for money calculations;
- store final order and payment amounts as auditable records;
- treat revenue, cash, refunds, receivables, expenses, and profit as separate concepts;
- use transactions for payment, refund, and balance-affecting operations.

## 7. Order and Status Decision

- use explicit order and workflow status enums;
- store status transition history;
- define allowed transitions in a domain-level state machine;
- store responsible employee and timestamp;
- use service workflow configuration rather than hardcoding only one workflow;
- preserve pricing snapshots in order service lines.

## 8. Soft Deletion Decision

Use soft deletion for:

- users;
- customers;
- services;
- inventory items;
- suppliers;
- orders and financial records where an audit trail must remain.

Use hard deletion only for records that have not entered an audit trail or are explicitly safe to remove under a documented retention policy.

## 9. API Decision

Use RESTful resource routes with:

- Zod request validation;
- server-side authorization;
- consistent success and error response shapes;
- pagination metadata;
- stable business error codes;
- no `tenantId` client override;
- audit metadata where required.

## 10. Logging and Errors

Use structured logging with:

- request or correlation identifier;
- tenant identifier where safe;
- outlet identifier where applicable;
- route and operation;
- redacted credentials and personal payment fields;
- stable error codes.

## 11. Testing Decision

Proposed test levels:

- unit tests for calculations and state transitions;
- integration tests for database operations;
- API tests for authorization;
- tenant-isolation tests;
- outlet-scope tests;
- frontend component and workflow tests;
- database migration tests.

## 12. Deployment Decision

Use environment-based configuration and stateless API instances.

MVP infrastructure should support:

- MySQL backups;
- environment secrets;
- reverse proxy and TLS;
- health checks;
- structured logs;
- migration execution during controlled deployment;
- future Redis and object storage.

## 13. Decisions Requiring Approval

- whether the MVP includes QRIS.
- whether delivery is in scope.
- exact workflow variants by service.
- refresh token storage and CSRF approach.
- customer privacy and retention requirements.
- tax and invoice regulations.
- whether every tenant-owned table will use a direct `tenantId` field or only enforce isolation through tenant-owned parents.

## 14. Implementation Status

- Phase 1 business analysis documents are complete.
- Phase 2 architecture documents are complete.
- Phase 3 project foundation is initialized.
- The foundation includes React/Vite/Tailwind, Express, Zod, Prisma, MySQL schema, standard API responses, logging, error handling, environment validation, and the first migration.
- Live database migration is pending a configured MySQL instance.
- Authentication and ERP modules begin in Phase 4.
- Phase 4 core authentication, tenant, outlet, customer, service, order, operation, and payment routes are implemented.
- Phase 5 advanced backend foundation routes are implemented for inventory, purchasing, finance, CRM, reporting, and subscriptions.
- Phase 6 QA validation is in progress/completed at the local workspace level.
- Eight automated tests pass, both production builds pass, both linters pass, and Prisma schema validation passes.
- Live MySQL migration and database integration tests require a configured MySQL instance.
- Production dependency audit currently reports 5 high-severity advisories associated primarily with Prisma tooling and Zod; upgrades require compatibility validation.
