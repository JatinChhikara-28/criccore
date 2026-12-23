CREATE TABLE `ScoreChange` (
  `matchId` INTEGER NOT NULL,
  `revision` INTEGER NOT NULL,
  `command` JSON NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`matchId`, `revision`),
  CONSTRAINT `ScoreChange_matchId_fkey` FOREIGN KEY (`matchId`) REFERENCES `Match`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Last-man-standing permits a final batter without a partner.
ALTER TABLE `Delivery` MODIFY `partnerId` INTEGER NULL;
