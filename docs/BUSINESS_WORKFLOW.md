# Business Workflow

## 1. Tenant and User Lifecycle

1. A platform super administrator or public registration process creates a tenant.
2. The tenant owner establishes the company profile and subscription state.
3. An administrator creates outlets and user accounts.
4. Each user receives roles and permitted outlet assignments.
5. Authentication resolves tenant and outlet context from the server-side identity.

Tenant context must never be accepted as a trusted client input.

## 2. Customer Lifecycle

1. Reception staff searches for an existing customer or creates a customer profile.
2. Customer contact details and addresses are saved within the tenant.
3. Customer membership, loyalty, segmentation, and notes are maintained.
4. Customer history is available for existing orders and payments.

## 3. Service Setup

1. An authorized administrator creates tenant-level service definitions.
2. The service is configured with pricing mode, estimated time, minimum weight, and availability.
3. Outlet administrators override prices or availability where outlet-specific configuration is enabled.
4. Service changes must not rewrite historical order pricing.

## 4. Order Lifecycle

1. Staff creates an order for an existing or newly created customer.
2. Staff selects the outlet and one or more services.
3. Weight or quantity is entered according to service pricing mode.
4. Discounts, vouchers, additional charges, and taxes are validated and applied.
5. The system calculates and stores the order total.
6. A unique order number is assigned.
7. The initial status is `ORDER_RECEIVED`.
8. An invoice or receipt becomes available when the order is created.

The order must retain immutable financial snapshots for services and charges even if service master data changes later.

## 5. Laundry Operational Workflow

```text
Order Received
      |
   Sorting
      |
    Washing
      |
    Drying
      |
    Ironing
      |
Quality Control
      |
   Packaging
      |
Ready for Pickup
      |
   Completed
```

For every transition:

- Verify the new status is allowed from the current status.
- Verify the acting employee has operational permission.
- Verify the employee or role can operate in the selected outlet.
- Record the responsible employee, timestamp, previous status, next status, and note.
- Run the transition and related audit record in a transaction.

Rejection or reprocessing must return the order to a configured previous or reprocessing state. It must not skip quality control or overwrite prior history.

## 6. Payment Workflow

1. Staff creates a payment against an existing order.
2. Payment method, amount, reference, and confirmation status are recorded.
3. The server calculates a new outstanding balance from confirmed payment records.
4. Partial payments do not mark the order as fully paid.
5. A confirmed total payment marks the order as paid.
6. Refunds create explicit refund records and adjust the outstanding or refunded balance.
7. Payment and balance changes use a database transaction.

An order must never become paid solely because a client supplied a `paid` field.

## 7. Pickup and Completion

1. The order reaches `READY_FOR_PICKUP`.
2. Staff confirms the customer or authorized recipient.
3. Payment state is checked according to pickup policy.
4. Staff completes the order and records completion details.
5. The completed order remains immutable for operational status and payment history purposes, except through authorized corrections.

## 8. Inventory Workflow

1. Inventory items are defined by category and unit.
2. An opening stock or purchase receipt creates a positive stock transaction.
3. Operational issue or adjustment creates an auditable stock-out or adjustment transaction.
4. The server updates outlet stock and appends a transaction in one operation.
5. Minimum stock is evaluated for alerts.
6. Negative balances are prevented unless a documented adjustment policy authorizes it.

## 9. Purchasing Workflow

1. Staff creates a purchase order for a supplier.
2. The purchase progresses through approval and ordering states.
3. Goods are received and matched to the purchase order.
4. Received quantities update stock and create accounting or payable records when implemented.
5. Supplier payments are recorded against purchases.

## 10. Finance Workflow

1. Confirmed customer payments represent cash movement and receivable settlement.
2. Expenses and purchases are recorded separately from revenue.
3. Profit and loss is calculated from realized revenues and recognized costs, not by counting unpaid orders.
4. Refunds are recorded as separate financial transactions.
5. Reports use date and outlet filters and tenant isolation.

## 11. Subscription Lifecycle

1. Tenant selects a plan or begins a trial.
2. Subscription status is tracked by effective and expiration dates.
3. Feature and usage limits are enforced in the backend.
4. Billing creates auditable subscription records.
5. Upgrade or downgrade creates a controlled plan transition.
6. Expired or restricted subscriptions block only features specified by the product policy.

## 12. Audit and Error Handling

- Administrative changes, status transitions, payments, refunds, stock changes, and purchases produce audit records.
- Rejected operations return stable error responses without partial mutations.
- Sensitive operations use transactions and post no success response unless committed.
- Cross-tenant and cross-outlet attempts are denied and logged without exposing unrelated records.
