# Refund and Goods Receiving

## Refund Workflow

1. Authorized user requests a refund.
2. Server validates payment status and tenant/outlet ownership.
3. Server reserves pending refunds against refundable payment value.
4. Refund is created as `PENDING`.
5. Authorized approver approves the refund.
6. Order paid/outstanding amounts are transactionally reconciled.
7. Refund becomes `CONFIRMED`.

Provider execution remains separate. A `CONFIRMED` internal refund must not be interpreted as external funds transfer without provider confirmation.

## Refund Tests Passed

- partial refund request;
- refundable balance validation;
- over-refund rejection;
- refund approval;
- transaction balance reconciliation.

## Goods Receiving Workflow

1. Validate purchase order tenant and outlet.
2. Validate purchase order line ownership.
3. Sum prior receipt quantities.
4. Reject quantities exceeding ordered quantities.
5. Create goods receipt and lines.
6. Update stock levels and append stock transactions.
7. Mark the purchase order received.
8. Append audit history.

Partial and full receipt are structurally supported. Quantity discrepancies are retained as discrepancy notes.

## Goods Receiving Tests Passed

- partial receipt;
- duplicate receipt by idempotency key;
- over-receipt rejection;
- supplier isolation;
- stock and audit creation.
