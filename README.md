# Laundryku ERP

## Prerequisites

- Node.js 20 or newer
- npm
- MySQL 8 or compatible

## Setup

1. Copy `.env.example` to `.env`.
2. Set a valid `DATABASE_URL` and strong JWT secrets.
3. Install dependencies:

   ```powershell
   npm.cmd install
   ```

4. Generate Prisma Client:

   ```powers
   npm.cmd run prisma:generate --workspace=backend
   ```

5. Apply migrations when MySQL is available:

   ```powershell
   npm.cmd run prisma:deploy --workspace=backend
   ```

6. Start development services:

   ```powershell
   npm.cmd run dev --workspace=backend
   npm.cmd run dev --workspace=frontend
   ```

The frontend runs at `http://localhost:5173`. The API health endpoint is `http://localhost:3000/api/v1/health`.

## Validation

```powershell
npm.cmd run test --workspace=backend
npm.cmd run build --workspace=backend
npm.cmd run build --workspace=frontend
npm.cmd run lint --workspace=backend
npm.cmd run lint --workspace=frontend
```

## Project Status

The repository currently contains:

- Phase 1 business and MVP documentation;
- Phase 2 architecture and database documentation;
- Phase 3 project foundation;
- one foundation Prisma migration for Tenant, User, TenantMembership, and Outlet.
- core and advanced ERP API foundations with matching Prisma migrations.
- decimal-safe order, payment, inventory, purchasing, and reporting calculations.
- authorization and order state-machine tests.

ERP modules are not considered complete until their backend authorization, frontend workflows, migrations, and tests are implemented.
