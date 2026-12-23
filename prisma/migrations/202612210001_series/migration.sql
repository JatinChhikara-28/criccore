ALTER TABLE `Competition` ADD COLUMN `points` JSON NULL;
ALTER TABLE `CompetitionTeam` ADD COLUMN `squad` JSON NULL;

CREATE TABLE `Fixture` (
  `competitionId` INTEGER NOT NULL,
  `number` SMALLINT UNSIGNED NOT NULL,
  `homeId` INTEGER NOT NULL,
  `awayId` INTEGER NOT NULL,
  `scheduledAt` DATETIME(3) NOT NULL,
  `venue` VARCHAR(191) NOT NULL,
  `format` ENUM('T5','T10','T20','ODI','CUSTOM') NOT NULL,
  `overs` SMALLINT UNSIGNED NOT NULL,
  `abandoned` BOOLEAN NOT NULL DEFAULT false,
  `revision` INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (`competitionId`, `number`),
  CONSTRAINT `Fixture_competitionId_fkey` FOREIGN KEY (`competitionId`) REFERENCES `Competition`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT valid_fixture CHECK (homeId <> awayId AND overs > 0 AND number > 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
