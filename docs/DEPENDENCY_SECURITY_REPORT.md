# Dependency Security Report

Date: 2026-12-06

## Applied Upgrades

### Zod

- Previous: 3.25.76
- Patched: 4.6.7
- Compatibility: verified by backend build and tests.
- Exposure: runtime validation.

### Vitest

- Previous: 2.1.9
- Patched: 5.1.2
- Compatibility: verified for backend/frontend tests.
- Exposure: development/test tooling.
- Node requirement updated to Node 22.12+.

### Cookie Parser

- Added for HttpOnly refresh-cookie parsing.
- Types added for backend compilation.

## Remaining Advisories

Final audit reports 4 high-severity advisories:

- `deepmerge-ts` below 8.0.0;
- `effect` through 3.22.0;
- transitive packages through `@prisma/config`;
- Prisma CLI range 6.13.0-dev.1 through affected 7/8 ranges.

## Affected Dependency Classification

- Runtime/application packages: Zod was runtime and patched.
- Development/tooling: Vitest was development-only and patched.
- Prisma CLI/tooling and transitive configuration packages: remaining advisories.
- `@prisma/client` runtime remains 6.19.3 and was validated against MySQL migrations.

## Compatibility Decision

No major Prisma upgrade was applied. The remaining advisories require a Prisma-compatible upgrade decision and should not be resolved with a blind latest-major upgrade.

Before a Prisma upgrade:

1. create a full backup;
2. use a disposable database;
3. upgrade one target Prisma minor/major line;
4. regenerate and validate the client;
5. rerun migrations and all tests;
6. compare generated SQL and runtime behavior.
