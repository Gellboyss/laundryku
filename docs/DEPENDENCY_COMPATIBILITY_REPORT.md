# Dependency Compatibility Report

## Remaining Advisories

The final audit reports 4 high-severity findings:

- `deepmerge-ts` below 8.0.0;
- `effect` through 3.22.0;
- transitive `@prisma/config`;
- Prisma CLI/tooling dependency ranges.

## Patched Packages

- Zod upgraded to 4.6.7 and backend compatible.
- Vitest upgraded to 5.1.2 and backend/frontend compatible.
- Node requirement is 22.12+ for the test toolchain.

## Prisma Investigation

- Installed Prisma: 6.19.3.
- Latest registry result: 8.0.0-rc.40.
- 8.0.0-rc.40 is prerelease and was not upgraded.
- A major Prisma upgrade would alter engine, migration, and generated-client behavior.
- No blind upgrade was performed.

## Safe Upgrade Decision

Before any Prisma 7/8 upgrade:

1. Back up an isolated and production-like database.
2. Upgrade one candidate stable minor/major line.
3. Regenerate Prisma Client.
4. Compare generated schema/client types.
5. Apply migrations to a fresh database.
6. Apply migrations to an existing-schema copy.
7. Re-run all tenant, payment, refund, inventory, and goods receipt tests.
8. Audit generated dependencies again.

The remaining 4 advisories are not falsely marked resolved.
