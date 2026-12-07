# System Architecture

## 1. Architectural Style

The system uses a modular monolith with clearly separated business domains.

```text
HTTP/API clients
      |
Express REST API
      |
Tenant and authorization context middleware
      |
Domain modules
  - Authentication
  - Tenants
  - Users
  - Outlets
  - Customers
  - Services
  - Orders
  - Operations
  - Payments
  - Inventory
  - Purchasing
  - Finance
  - CRM
  - Reporting
  - Subscriptions
      |
Prisma data access
      |
MySQL
```

## 2. Module Principles

Each module owns:

- HTTP routes;
- Zod request schemas;
- authorization policies;
- domain services;
- domain types;
- Prisma access for its entities;
- focused integration tests.

Controllers remain thin. Business rules belong in services and domain models. Cross-module access occurs through explicit public application services, not by importing another module's internal repository.

## 3. Runtime Layers

```text
routes -> controllers -> application services -> domain services -> repositories/Prisma
                         |
                    authorization
                    transaction boundary
                    audit recording
```

Infrastructure concerns such as database connection, logging, object storage, Redis, and notification providers remain outside business modules.

## 4. Tenant and Outlet Context

Every authenticated request carries server-verified context:

```text
{
  userId,
  tenantId,
  roles,
  permissions,
  assignedOutletIds
}
```

Tenant and outlet IDs are never taken from arbitrary request bodies or query parameters as authority. The tenant ID is derived from authenticated membership. Outlet authorization is derived from membership and assignments.

## 5. Transaction Boundaries

Transactions are mandatory for:

- order creation and service-line snapshots;
- status transitions and audit history;
- payment confirmation and balance changes;
- refunds;
- inventory stock changes;
- purchase receiving;
- subscription plan changes;
- tenant and user onboarding.

## 6. Proposed Backend Structure

```text
backend/
  src/
    app.ts
    server.ts
    config/
      env.ts
      logger.ts
    shared/
      auth/
      authorization/
      validation/
      errors/
      prisma/
      tenancy/
      audit/
      http/
      utils/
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
  prisma/
    schema.prisma
    migrations/
  tests/
```

## 7. Proposed Frontend Structure

```text
frontend/
  src/
    app/
      router/
      providers/
    layouts/
    components/
      ui/
      forms/
      tables/
      feedback/
    features/
      auth/
      tenants/
      outlets/
      customers/
      services/
      orders/
      operations/
      payments/
      inventory/
      purchasing/
      finance/
      reporting/
      subscriptions/
    services/
    hooks/
    stores/
    utils/
    types/
```

## 8. State and Caching

- React Query or an equivalent server-state layer may cache API data.
- Redis is deferred until rate limiting, notifications, or cache scale requires it.
- Session state is server-verifiable and never silently trusted from frontend local state.
- Reports may be calculated from source tables first and cached only after correctness and invalidation rules are defined.

## 9. Integrations

External integrations use provider interfaces:

```text
PaymentProvider
NotificationProvider
ObjectStorageProvider
```

Adapters implement provider-specific behavior without leaking provider SDK types into domain modules.

## 10. Availability and Scaling

- API instances are stateless.
- Refresh tokens use a server-side store or revocation table.
- Database is the transaction authority.
- Redis may later provide distributed rate limiting and job coordination.
- Worker processes may later use the same modular domain services.
- Schema migrations remain centralized and backward-compatible.
