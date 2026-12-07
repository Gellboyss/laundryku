ALTER TABLE `User`
    ADD COLUMN `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `lockoutUntil` DATETIME(3) NULL,
    ADD COLUMN `reauthenticatedAt` DATETIME(3) NULL;

ALTER TABLE `RefreshToken`
    ADD COLUMN `familyId` VARCHAR(191) NULL,
    ADD COLUMN `membershipId` VARCHAR(191) NULL,
    ADD COLUMN `sessionLabel` VARCHAR(191) NULL,
    ADD COLUMN `revokedReason` VARCHAR(191) NULL;

UPDATE `RefreshToken` SET `familyId` = UUID() WHERE `familyId` IS NULL;
UPDATE `RefreshToken` r
SET r.membershipId = (
    SELECT tm.id FROM `TenantMembership` tm
    WHERE tm.userId = r.userId
    AND tm.status = 'ACTIVE'
    ORDER BY tm.createdAt ASC
    LIMIT 1
)
WHERE r.membershipId IS NULL;
ALTER TABLE `RefreshToken` MODIFY COLUMN `familyId` VARCHAR(191) NOT NULL;
ALTER TABLE `RefreshToken` MODIFY COLUMN `membershipId` VARCHAR(191) NOT NULL;

CREATE INDEX `RefreshToken_familyId_idx` ON `RefreshToken`(`familyId`);
