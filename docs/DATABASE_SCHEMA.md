# Database Schema Proposal

## 1. Principles

- primary keys use ULIDs or UUIDs;
- tenant IDs are explicit;
- timestamps use UTC with no timezone ambiguity;
- money uses `DECIMAL(19,4)` or stricter tenant-configured precision;
- quantity and weight use `DECIMAL(19,4)`;
- enum values use controlled database enums or validated application constants;
- historical records are append-only where practical;
- foreign keys are enforced.

## 2. Core Tables

### tenants

- `id`
- `name`
- `slug` unique
- `status`
- `currencyCode`
- `timezone`
- `createdAt`
- `updatedAt`
- `deletedAt`

### users

- `id`
- `email` unique globally or verified tenant membership separately
- `passwordHash`
- `fullName`
- `phone`
- `status`
- `createdAt`
- `updatedAt`
- `deletedAt`

### tenant_memberships

- `id`
- `tenantId`
- `userId`
- `status`
- unique `(tenantId, userId)`

### roles and permissions

- `roles`
- `permissions`
- `role_permissions`
- `membership_roles`

Permission assignment is to tenant memberships, while global platform roles are held separately.

### outlets

- `id`
- `tenantId`
- `name`
- `address`
- `phone`
- `status`
- `createdAt`
- `updatedAt`
- `deletedAt`

Unique `(tenantId, code)`.

### user_outlets

- `id`
- `tenantId`
- `membershipId`
- `outletId`
- unique `(membershipId, outletId)`

## 3. Customer Tables

### customers

- `id`
- `tenantId`
- `code`
- `fullName`
- `phone`
- `email`
- `status`
- `notes`
- `deletedAt`

Unique `(tenantId, code)`.

### customer_addresses

- `id`
- `tenantId`
- `customerId`
- `label`
- `address`
- `recipientName`
- `phone`
- `isDefault`

## 4. Service and Order Tables

### services

- `id`
- `tenantId`
- `code`
- `name`
- `pricingMode` `WEIGHT` or `ITEM`
- `unitPrice`
- `minimumWeight`
- `estimatedMinutes`
- `isAvailable`
- `workflowTemplateId`
- `deletedAt`

### outlet_services

- `tenantId`
- `outletId`
- `serviceId`
- `unitPrice`
- `isAvailable`
- unique `(tenantId, outletId, serviceId)`

### workflow_templates

- `id`
- `tenantId`
- `code`
- `name`
- `isActive`

### workflow_transitions

- `id`
- `tenantId`
- `templateId`
- `fromStatus`
- `toStatus`
- `isReprocessing`
- unique `(templateId, fromStatus, toStatus)`

### orders

- `id`
- `tenantId`
- `outletId`
- `customerId`
- `orderNumber`
- `status`
- `subtotal`
- `discountAmount`
- `additionalChargeAmount`
- `taxAmount`
- `totalAmount`
- `paidAmount`
- `outstandingAmount`
- `notes`
- `receivedAt`
- `completedAt`
- `deletedAt`

Unique `(tenantId, orderNumber)`.

### order_services

- `id`
- `tenantId`
- `orderId`
- `serviceId`
- `serviceNameSnapshot`
- `pricingModeSnapshot`
- `quantity`
- `weight`
- `unitPriceSnapshot`
- `lineTotal`

### order_status_history

- `id`
- `tenantId`
- `orderId`
- `fromStatus`
- `toStatus`
- `actingUserId`
- `notes`
- `occurredAt`

Append-only.

## 5. Payment Tables

### payments

- `id`
- `tenantId`
- `outletId`
- `orderId`
- `amount`
- `method`
- `status`
- `reference`
- `confirmedAt`
- `recordedByUserId`
- `idempotencyKey`

Unique `(tenantId, idempotencyKey)` when supplied.

### refunds

- `id`
- `tenantId`
- `paymentId`
- `amount`
- `reason`
- `status`
- `refundedAt`
- `recordedByUserId`

## 6. Inventory Tables

### inventory_categories

- `id`
- `tenantId`
- `name`
- `deletedAt`

### inventory_items

- `id`
- `tenantId`
- `categoryId`
- `code`
- `name`
- `unit`
- `minimumStock`
- `deletedAt`

### stock_levels

- `id`
- `tenantId`
- `outletId`
- `itemId`
- `quantity`
- unique `(tenantId, outletId, itemId)`

### stock_transactions

- `id`
- `tenantId`
- `outletId`
- `itemId`
- `type`
- `quantityDelta`
- `balanceAfter`
- `referenceType`
- `referenceId`
- `actingUserId`
- `occurredAt`

Append-only.

## 7. Purchasing Tables

- `suppliers`
- `purchase_orders`
- `purchase_order_lines`
- `goods_receipts`
- `goods_receipt_lines`
- `supplier_payments`

All are tenant scoped and outlet scoped where applicable.

## 8. Finance Tables

### finance_entries

- `id`
- `tenantId`
- `outletId`
- `entryType`
- `category`
- `amount`
- `currencyCode`
- `referenceType`
- `referenceId`
- `occurredAt`
- `description`

### bank_accounts

- `id`
- `tenantId`
- `name`
- `accountNumberMasked`
- `balanceSnapshot`
- `status`

## 9. CRM and Subscription Tables

- `loyalty_accounts`
- `loyalty_transactions`
- `membership_plans`
- `customer_memberships`
- `promotions`
- `vouchers`
- `voucher_usage`
- `subscription_plans`
- `subscriptions`
- `subscription_billing_records`

## 10. Audit Tables

### audit_logs

- `id`
- `tenantId`
- `outletId`
- `actingUserId`
- `action`
- `entityType`
- `entityId`
- `beforeState`
- `afterState`
- `correlationId`
- `occurredAt`

Sensitive fields are excluded or encrypted according to retention policy.

## 11. Indexes

Important indexes include:

- `(tenantId, deletedAt, status)` for tenant resources;
- `(tenantId, outletId, status)` for outlet orders;
- `(tenantId, customerId, receivedAt)` for customer history;
- `(tenantId, orderNumber)` unique;
- `(tenantId, orderId, occurredAt)` for status history;
- `(tenantId, orderId, confirmedAt)` for payments;
- `(tenantId, outletId, itemId)` unique for stock;
- `(tenantId, outletId, occurredAt)` for stock reports;
- `(tenantId, occurredAt)` for finance and audit reports.
