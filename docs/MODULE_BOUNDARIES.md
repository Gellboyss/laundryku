# Module Boundaries

## 1. Shared Kernel

The shared kernel contains cross-cutting infrastructure only:

- authenticated tenant context;
- authorization primitives;
- Zod validation helpers;
- Prisma client and transaction helpers;
- HTTP responses and errors;
- audit middleware;
- logging;
- pagination;
- decimal utilities;
- UTC date utilities.

It must not contain laundry-specific business rules.

## 2. Authentication

Responsibilities:

- login, logout, refresh, and account status;
- password hashing and credential verification;
- token issuance and revocation;
- tenant membership resolution.

Dependencies:

- users;
- tenants;
- audit.

## 3. Tenants

Responsibilities:

- tenant profile;
- tenant settings;
- tenant lifecycle;
- tenant subscription status.

Dependencies:

- subscriptions;
- audit.

## 4. Users

Responsibilities:

- user and membership records;
- role assignment;
- outlet assignment;
- user activation and deactivation.

Dependencies:

- tenants;
- outlets;
- authorization;
- audit.

## 5. Outlets

Responsibilities:

- outlet records;
- outlet configuration;
- outlet membership and access scope.

Dependencies:

- tenants;
- users;
- audit.

## 6. Customers

Responsibilities:

- customer profiles;
- addresses;
- notes;
- membership and segmentation data.

Dependencies:

- tenants;
- outlets;
- CRM.

## 7. Services

Responsibilities:

- service definitions;
- pricing rules;
- estimated duration;
- outlet availability and overrides;
- workflow template association.

Dependencies:

- tenants;
- outlets;
- operations.

## 8. Orders

Responsibilities:

- order creation and numbering;
- service lines;
- calculated totals;
- invoice data;
- customer and outlet association;
- order correction policies.

Dependencies:

- customers;
- services;
- outlets;
- operations;
- payments;
- users;
- audit.

## 9. Operations

Responsibilities:

- workflow templates;
- allowed status transitions;
- transition history;
- operational notes;
- rejection and reprocessing rules.

Dependencies:

- orders;
- users;
- outlets;
- audit.

## 10. Payments

Responsibilities:

- payment records;
- balance calculation;
- payment confirmation;
- refunds;
- payment report data.

Dependencies:

- orders;
- finance;
- users;
- audit.

## 11. Inventory

Responsibilities:

- inventory categories and units;
- stock by outlet;
- stock in/out and adjustments;
- minimum-stock alerts;
- stock transaction history.

Dependencies:

- outlets;
- purchasing;
- operations;
- audit.

## 12. Purchasing

Responsibilities:

- suppliers;
- purchase orders;
- goods receiving;
- purchase history;
- supplier payable data.

Dependencies:

- outlets;
- inventory;
- finance;
- audit.

## 13. Finance

Responsibilities:

- expense and income records;
- bank and cash accounts;
- receivable and payable summaries;
- profit and loss reporting.

Dependencies:

- payments;
- purchasing;
- outlets;
- audit.

## 14. CRM

Responsibilities:

- membership plans;
- loyalty points;
- promotional discounts;
- vouchers;
- notification preferences;
- retention metrics.

Dependencies:

- customers;
- orders;
- payments;
- outlets.

## 15. Reporting

Responsibilities:

- read models and report queries;
- date-range and outlet filters;
- revenue and operational summaries;
- export coordination when added.

Dependencies:

- orders;
- operations;
- payments;
- inventory;
- finance;
- users;
- outlets.

## 16. Subscriptions

Responsibilities:

- plans;
- tenant subscription lifecycle;
- usage limits;
- billing history;
- feature entitlements.

Dependencies:

- tenants;
- platform administration.

## 17. Cross-Module Dependency Rules

- No module imports another module's private repository or controller.
- Cross-module calls use exported application services or domain events.
- Reporting may read source records but must not mutate operational records.
- Payments may settle an order only through an exported order application service or an explicitly managed transaction boundary.
- Operations may not calculate payment state.
- Purchasing may update inventory only through an inventory application operation.
- Cross-module events are asynchronous only when the receiving operation is safe to retry.
