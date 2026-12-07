-- Generated compatibility migration
ALTER TABLE `financeentry` DROP FOREIGN KEY `FinanceEntry_outletId_fkey`;
ALTER TABLE `financeentry` DROP FOREIGN KEY `FinanceEntry_tenantId_fkey`;
ALTER TABLE `inventorycategory` DROP FOREIGN KEY `InventoryCategory_tenantId_fkey`;
ALTER TABLE `inventoryitem` DROP FOREIGN KEY `InventoryItem_tenantId_fkey`;
ALTER TABLE `loyaltyaccount` DROP FOREIGN KEY `LoyaltyAccount_customerId_fkey`;
ALTER TABLE `loyaltyaccount` DROP FOREIGN KEY `LoyaltyAccount_tenantId_fkey`;
ALTER TABLE `outletservice` DROP FOREIGN KEY `OutletService_outletId_fkey`;
ALTER TABLE `promotion` DROP FOREIGN KEY `Promotion_tenantId_fkey`;
ALTER TABLE `purchaseorder` DROP FOREIGN KEY `PurchaseOrder_outletId_fkey`;
ALTER TABLE `purchaseorder` DROP FOREIGN KEY `PurchaseOrder_tenantId_fkey`;
ALTER TABLE `stocklevel` DROP FOREIGN KEY `StockLevel_outletId_fkey`;
ALTER TABLE `stocktransaction` DROP FOREIGN KEY `StockTransaction_outletId_fkey`;
ALTER TABLE `subscription` DROP FOREIGN KEY `Subscription_tenantId_fkey`;
ALTER TABLE `supplier` DROP FOREIGN KEY `Supplier_tenantId_fkey`;

ALTER TABLE `customer` MODIFY `notes` VARCHAR(191) NULL;
ALTER TABLE `financeentry` MODIFY `description` VARCHAR(191) NULL;
ALTER TABLE `order` MODIFY `notes` VARCHAR(191) NULL;
ALTER TABLE `orderstatushistory` MODIFY `notes` VARCHAR(191) NULL;
ALTER TABLE `purchaseorder` MODIFY `notes` VARCHAR(191) NULL;
