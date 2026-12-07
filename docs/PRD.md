# Product Requirement Document

## 1. Document Purpose

This document defines the product requirements for a multi-tenant Laundry ERP SaaS platform. It is the Phase 1 baseline for the system described in the master prompt.

## 2. Product Vision

The platform is an integrated operational and administrative system for laundry businesses. It will serve independent laundry companies, including small businesses, multi-outlet chains, and enterprise operators.

Each tenant is a laundry company with independently isolated users, outlets, customers, orders, inventory, financial records, subscriptions, and configuration.

## 3. Target Users

- Platform super administrators
- Tenant owners and directors
- Tenant administrators
- Outlet managers
- Cashiers and reception staff
- Laundry operational staff
- Drivers or delivery staff
- Accountants and finance staff
- Customers

## 4. Product Goals

- Centralize customer, order, outlet, operations, payment, inventory, and reporting workflows.
- Prevent cross-tenant data access and maintain outlet-level authorization.
- Provide a configurable laundry process for different service types.
- Preserve a complete audit trail for operational, financial, and administrative changes.
- Support responsive use on desktop and mobile devices.
- Provide a scalable foundation for SaaS subscriptions and future integrations.

## 5. Functional Scope

### 5.1 Authentication and Authorization

- User registration and login.
- Secure logout and session management.
- JWT access tokens and refresh token handling.
- Password hashing using Argon2id or bcrypt.
- Role-based and permission-based authorization.
- Tenant and outlet context enforcement.
- Account status and user deactivation.
- Activity and audit logging.

### 5.2 Tenant Management

- Company registration and profile management.
- Tenant subscription status and configuration.
- Business settings, including currency and timezone.
- Tenant-scoped branding and operational settings.
- Platform super-administrator capabilities.

### 5.3 Outlet Management

- Create and manage multiple outlets.
- Assign outlets to users.
- Restrict outlet users to authorized outlets.
- Maintain outlet-specific staff, inventory, services, orders, and reports.

### 5.4 Employee Management

- Employee profiles and account linkage.
- Role and outlet assignments.
- Employee status.
- Operational responsibility tracking.
- Activity and performance reporting.

### 5.5 Customer Management

- Customer profile and contact information.
- Multiple delivery and billing addresses.
- Order history.
- Notes and membership status.
- Loyalty points and customer segmentation.

### 5.6 Service Management

- Regular laundry, express laundry, dry cleaning, ironing, bed-cover cleaning, shoe cleaning, and special item cleaning.
- Pricing per kilogram or item.
- Estimated processing time.
- Minimum weight.
- Availability status.
- Outlet-specific prices and services.
- Configurable service workflows.

### 5.7 Order Management

- Create and edit orders within the permitted lifecycle.
- Select tenant, customer, outlet, and services.
- Record weight and item quantity.
- Calculate service totals, discounts, additional charges, taxes if configured, and final amount.
- Generate immutable unique order numbers.
- Create invoices and printable receipts.
- Track complete status history.
- Support customer pickup and optional delivery metadata.

### 5.8 Laundry Operations

The base operational workflow is:

1. Order Received
2. Sorting
3. Washing
4. Drying
5. Ironing
6. Quality Control
7. Packaging
8. Ready for Pickup
9. Completed

The system must:

- Restrict invalid state transitions.
- Record the responsible employee and timestamp for each transition.
- Store operational notes.
- Support rejection and reprocessing within configured rules.
- Preserve transition history.
- Allow services or order types to use configured workflow variants.

### 5.9 Payment Management

- Cash and bank transfer payments.
- QRIS integration when configured.
- Partial and multiple payments per order.
- Outstanding balances.
- Refund records.
- Payment history.
- Daily payment reports.
- An order may only display as paid when a confirmed payment record, or equivalent audited settlement, covers the payable amount.

### 5.10 Inventory Management

- Inventory categories and units of measurement.
- Tenant and outlet stock levels.
- Stock in, stock out, adjustment, and audit transactions.
- Minimum stock alerts.
- Consumption by laundry operations where configured.
- Complete inventory history.
- Rejection of negative stock where stock policy requires it.

### 5.11 Supplier and Purchasing

- Supplier profiles.
- Purchase orders.
- Goods receiving.
- Supplier payments.
- Purchase history and purchasing reports.

### 5.12 Finance and Accounting

- Income and expense records.
- Bank and cash accounts.
- Accounts receivable and payable.
- Financial summaries.
- Profit and loss reports.
- Clear separation between revenue recognition, cash movement, refunds, expenses, receivable balances, and profit.

### 5.13 CRM and Marketing

- Customer segmentation.
- Membership plans.
- Loyalty points.
- Promotional discounts.
- Vouchers and usage limits.
- Notifications.
- Retention reports.

### 5.14 Reporting and Analytics

- Daily and monthly revenue.
- Total order count.
- Average order value.
- Outstanding payments.
- Operational performance.
- Employee performance.
- Outlet comparison.
- Inventory reports.
- Profit and loss.
- Date-range and outlet filters.
- Export should be added only when the reporting API proves stable.

### 5.15 SaaS Subscription Management

- Subscription plans.
- Monthly and annual billing.
- Free trial.
- Feature restrictions and usage limits.
- Subscription lifecycle status.
- Billing history.
- Upgrade and downgrade.
- Platform super-administrator management.

## 6. Non-Functional Requirements

- Multi-tenant isolation must be enforced in every tenant-owned database operation.
- Sensitive operations must use transactions and appropriate locking.
- API responses must use consistent status, error, metadata, and pagination formats.
- Monetary values must use decimal database types and decimal-safe application calculations.
- All timestamps must be stored consistently in UTC.
- Password and payment secrets must never be exposed through logs or API responses.
- Database schema changes must use migrations.
- REST endpoints must perform server-side authorization and validation.
- The platform must support responsive desktop and mobile layouts.
- Critical workflows must have automated tests.
- Logs must support traceability without storing unnecessary sensitive data.
- System design must allow horizontal scaling of stateless API instances.

## 7. Data and Integrity Principles

- Every tenant-owned record must carry a tenant identifier directly or through a securely enforced tenant-owned parent.
- Client-provided tenant identifiers must never determine tenant context.
- Tenant context must come from authenticated server-side identity and verified membership.
- Foreign keys and unique constraints must protect relationships and identifiers.
- Status fields must use explicit enums or controlled transition logic.
- Historical operational and financial records must be retained where required.
- Soft deletion should be used for operational records that must remain auditable.
- Database transactions must cover order settlement, payment, stock movement, purchase receipt, refund, and status-transition operations.

## 8. Security and Privacy

- Strong password hashing.
- Secure access and refresh token handling.
- Input validation with Zod.
- SQL injection prevention through Prisma parameterization.
- XSS prevention in frontend rendering and uploaded content handling.
- CSRF protection where applicable to cookie-based or browser-sensitive flows.
- API rate limiting.
- Security headers.
- Backend permission checks independent of frontend checks.
- File upload type, size, and content validation.
- Audit logging.
- Secrets from environment variables.
- Least-privilege service and database credentials.

## 9. MVP Product Boundary

The MVP will deliver the core value chain:

authentication and tenancy; tenants and users; outlets; customers; services; orders; laundry operations; payments; basic reports; and basic responsive UI.

Advanced inventory, purchasing, finance, CRM, subscription billing, integration automation, and detailed analytics are subsequent phases unless required to protect data integrity in the MVP.

## 10. Acceptance Criteria

- A user cannot read or mutate another tenant's data.
- A user cannot access an outlet outside the assigned outlet scope.
- An order follows valid transitions and retains history.
- Payment records determine payable and paid status.
- A partial payment leaves an outstanding balance.
- Stock movements preserve quantity and history.
- Invalid API input is rejected consistently.
- Critical workflows are covered by automated tests.
- The application renders and operates responsively.

## 11. Open Questions for Approval

- Is QRIS integration required for the MVP or can it remain provider-configurable for a later phase?
- Which workflow variants are mandatory for express, dry cleaning, or special items?
- What customer-facing channels are required: WhatsApp only, or also email and SMS?
- Will delivery be managed inside the MVP order lifecycle or tracked externally?
- What tax rules and invoice formats are legally required in the deployment country?
- What retention period is required for order, payment, and audit records?
- Are soft deletion and account anonymization required for customer privacy compliance?
