ALTER TABLE `Order` ADD COLUMN `version` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `Payment` ADD COLUMN `version` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `Refund`
    ADD COLUMN `approvedByUserId` VARCHAR(191) NULL,
    ADD COLUMN `confirmedAt` DATETIME(3) NULL,
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `StockTransaction`
    ADD COLUMN `idempotencyKey` VARCHAR(191) NULL;
ALTER TABLE `StockLevel`
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX `StockTransaction_tenantId_idempotencyKey_key`
    ON `StockTransaction`(`tenantId`, `idempotencyKey`);
