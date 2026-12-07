# Database Integrity Report

## Fresh Migration Result

Final isolated MariaDB database:

- 7 migrations applied successfully;
- 43 foreign-key constraints;
- 191 indexes;
- 7 migration records;
- DECIMAL(19,4) financial and quantity fields;
- DATETIME(3) timestamp fields;
- tenant, outlet, membership, refresh-family, audit, and goods receipt structures.

## Cross-Tenant Relationships

Application validation is implemented for:

- customer/outlet references;
- order/outlet/customer references;
- payment/order/outlet references;
- inventory/outlet/item references;
- purchase supplier/outlet/item references;
- goods receipt purchase/outlet/line/item references.

Direct foreign keys complement application validation.

Composite tenant foreign keys were not introduced after MariaDB rejected the proposed nullable/direct/composite combinations. This mismatch remains documented and must be resolved through a reviewed migration design before production.

## Timestamps

The schema uses DATETIME(3). Application timestamps use UTC-capable JavaScript `Date` values. Database/session timezone behavior should be enforced explicitly in production configuration.

## Transactions

Serializable transactions are used for payment, refund, goods receipt, stock mutation, and sensitive order transitions.

## Migration Verification

No existing production data was deleted or migrated. Migration verification used isolated databases only.
