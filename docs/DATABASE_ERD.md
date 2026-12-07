# Database ERD

## 1. ERD

```mermaid
erDiagram
    TENANT ||--o{ TENANT_MEMBERSHIP : has
    USER ||--o{ TENANT_MEMBERSHIP : belongs
    TENANT ||--o{ OUTLET : operates
    TENANT_MEMBERSHIP ||--o{ USER_OUTLET : assigned
    OUTLET ||--o{ USER_OUTLET : includes
    TENANT ||--o{ CUSTOMER : owns
    CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
    TENANT ||--o{ SERVICE : defines
    OUTLET ||--o{ OUTLET_SERVICE : configures
    SERVICE ||--o{ OUTLET_SERVICE : has
    TENANT ||--o{ ORDER : owns
    OUTLET ||--o{ ORDER : receives
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--o{ ORDER_SERVICE : contains
    SERVICE ||--o{ ORDER_SERVICE : priced_as
    ORDER ||--o{ STATUS_HISTORY : has
    USER ||--o{ STATUS_HISTORY : responsible
    SERVICE ||--o{ WORKFLOW_TEMPLATE : uses
    WORKFLOW_TEMPLATE ||--o{ WORKFLOW_TRANSITION : allows
    ORDER ||--o{ PAYMENT : settles
    PAYMENT ||--o{ REFUND : reverses
    TENANT ||--o{ INVENTORY_CATEGORY : owns
    TENANT ||--o{ INVENTORY_ITEM : owns
    INVENTORY_CATEGORY ||--o{ INVENTORY_ITEM : groups
    OUTLET ||--o{ STOCK_LEVEL : maintains
    INVENTORY_ITEM ||--o{ STOCK_LEVEL : stocked_as
    OUTLET ||--o{ STOCK_TRANSACTION : records
    INVENTORY_ITEM ||--o{ STOCK_TRANSACTION : moves
    TENANT ||--o{ SUPPLIER : owns
    OUTLET ||--o{ PURCHASE_ORDER : creates
    SUPPLIER ||--o{ PURCHASE_ORDER : receives
    PURCHASE_ORDER ||--o{ PURCHASE_ORDER_LINE : contains
    PURCHASE_ORDER ||--o{ GOODS_RECEIPT : has
    GOODS_RECEIPT ||--o{ GOODS_RECEIPT_LINE : contains
    TENANT ||--o{ BANK_ACCOUNT : has
    TENANT ||--o{ FINANCE_ENTRY : records
    CUSTOMER ||--o{ LOYALTY_ACCOUNT : has
    TENANT ||--o{ MEMBERSHIP_PLAN : defines
    TENANT ||--o{ PROMOTION : creates
    TENANT ||--o{ SUBSCRIPTION : subscribes
    SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : defines
    TENANT ||--o{ AUDIT_LOG : generates
    USER ||--o{ AUDIT_LOG : performs
```

## 2. Tenant Ownership

Tenant-owned entities carry `tenantId` directly or are reachable only through a tenant-owned parent.

Key direct tenant relationships:

- TenantMembership
- Outlet
- Customer
- CustomerAddress
- Service
- Order
- OrderService
- StatusHistory
- Payment
- InventoryCategory
- InventoryItem
- StockLevel
- StockTransaction
- Supplier
- PurchaseOrder
- FinanceEntry
- LoyaltyAccount
- MembershipPlan
- Promotion
- Subscription
- AuditLog

## 3. Composite Relationships

Tenant consistency must be guaranteed for:

- OutletService `(tenantId, outletId, serviceId)`
- Order `(tenantId, outletId, customerId)`
- OrderService `(tenantId, orderId, serviceId)`
- StatusHistory `(tenantId, orderId, actingUserId)`
- Payment `(tenantId, orderId)`
- StockLevel `(tenantId, outletId, itemId)`
- StockTransaction `(tenantId, outletId, itemId)`
- PurchaseOrder `(tenantId, outletId, supplierId)`

## 4. Deletion Policy

Use soft deletion for:

- Tenant
- User
- Customer
- Outlet
- Service
- InventoryItem
- Supplier
- Order
- Payment
- PurchaseOrder

Use retention or append-only treatment for:

- StatusHistory
- Payment
- Refund
- StockTransaction
- GoodsReceipt
- FinanceEntry
- AuditLog
