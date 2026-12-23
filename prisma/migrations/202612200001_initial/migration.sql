-- CreateTable
CREATE TABLE `User` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(254) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `tokenHash` CHAR(64) NOT NULL,
    `userId` INTEGER NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `Session_userId_expiresAt_idx`(`userId`, `expiresAt`),
    PRIMARY KEY (`tokenHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShareLink` (
    `tokenHash` CHAR(64) NOT NULL,
    `ownerId` INTEGER NOT NULL,
    `matchId` INTEGER NULL,
    `rankings` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,

    PRIMARY KEY (`tokenHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Player` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ownerId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    INDEX `Player_ownerId_name_idx`(`ownerId`, `name`),
    UNIQUE INDEX `Player_ownerId_id_key`(`ownerId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Team` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ownerId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `Team_ownerId_id_key`(`ownerId`, `id`),
    UNIQUE INDEX `Team_ownerId_name_key`(`ownerId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TeamPlayer` (
    `ownerId` INTEGER NOT NULL,
    `teamId` INTEGER NOT NULL,
    `playerId` INTEGER NOT NULL,

    PRIMARY KEY (`teamId`, `playerId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Competition` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ownerId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `format` ENUM('SERIES', 'GROUPS', 'ROUND_ROBIN') NOT NULL,
    `matchCount` SMALLINT UNSIGNED NOT NULL,
    `overs` SMALLINT UNSIGNED NOT NULL,
    `playersPerSide` SMALLINT UNSIGNED NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Competition_ownerId_createdAt_idx`(`ownerId`, `createdAt`),
    UNIQUE INDEX `Competition_ownerId_id_key`(`ownerId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TournamentGroup` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `competitionId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `TournamentGroup_competitionId_id_key`(`competitionId`, `id`),
    UNIQUE INDEX `TournamentGroup_competitionId_name_key`(`competitionId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CompetitionTeam` (
    `ownerId` INTEGER NOT NULL,
    `competitionId` INTEGER NOT NULL,
    `teamId` INTEGER NOT NULL,
    `groupId` INTEGER NULL,

    UNIQUE INDEX `CompetitionTeam_ownerId_competitionId_teamId_key`(`ownerId`, `competitionId`, `teamId`),
    PRIMARY KEY (`competitionId`, `teamId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Match` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ownerId` INTEGER NOT NULL,
    `competitionId` INTEGER NULL,
    `number` SMALLINT UNSIGNED NULL,
    `overs` SMALLINT UNSIGNED NOT NULL,
    `scheduledAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,
    `status` ENUM('SCHEDULED', 'LIVE', 'INTERVAL', 'FINISHED', 'ABANDONED') NOT NULL DEFAULT 'SCHEDULED',
    `result` VARCHAR(191) NULL,
    `revision` INTEGER NOT NULL DEFAULT 0,

    INDEX `Match_ownerId_scheduledAt_idx`(`ownerId`, `scheduledAt`),
    UNIQUE INDEX `Match_ownerId_id_key`(`ownerId`, `id`),
    UNIQUE INDEX `Match_competitionId_number_key`(`competitionId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MatchTeam` (
    `ownerId` INTEGER NOT NULL,
    `matchId` INTEGER NOT NULL,
    `teamId` INTEGER NOT NULL,
    `side` TINYINT UNSIGNED NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `MatchTeam_matchId_side_key`(`matchId`, `side`),
    UNIQUE INDEX `MatchTeam_ownerId_matchId_teamId_key`(`ownerId`, `matchId`, `teamId`),
    PRIMARY KEY (`matchId`, `teamId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MatchPlayer` (
    `ownerId` INTEGER NOT NULL,
    `matchId` INTEGER NOT NULL,
    `teamId` INTEGER NOT NULL,
    `playerId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`matchId`, `playerId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Innings` (
    `matchId` INTEGER NOT NULL,
    `number` TINYINT UNSIGNED NOT NULL,
    `battingTeamId` INTEGER NOT NULL,
    `endedAt` DATETIME(3) NULL,

    PRIMARY KEY (`matchId`, `number`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Delivery` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `matchId` INTEGER NOT NULL,
    `inningsNo` TINYINT UNSIGNED NOT NULL,
    `sequence` INTEGER UNSIGNED NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `strikerId` INTEGER NOT NULL,
    `partnerId` INTEGER NOT NULL,
    `bowlerId` INTEGER NOT NULL,
    `isBall` BOOLEAN NOT NULL DEFAULT true,
    `runs` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `wides` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `noBalls` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `byes` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `legByes` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `boundary` BOOLEAN NOT NULL DEFAULT false,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `voidedAt` DATETIME(3) NULL,

    UNIQUE INDEX `Delivery_requestId_key`(`requestId`),
    UNIQUE INDEX `Delivery_matchId_inningsNo_sequence_key`(`matchId`, `inningsNo`, `sequence`),
    UNIQUE INDEX `Delivery_matchId_id_key`(`matchId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Dismissal` (
    `deliveryId` INTEGER NOT NULL,
    `matchId` INTEGER NOT NULL,
    `playerId` INTEGER NOT NULL,
    `kind` ENUM('CAUGHT', 'LBW', 'BOWLED', 'RUN_OUT', 'HIT_WICKET', 'RETIRED_OUT', 'RETIRED_HURT') NOT NULL,

    UNIQUE INDEX `Dismissal_matchId_deliveryId_key`(`matchId`, `deliveryId`),
    PRIMARY KEY (`deliveryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FieldingEvent` (
    `deliveryId` INTEGER NOT NULL,
    `matchId` INTEGER NOT NULL,
    `playerId` INTEGER NOT NULL,
    `action` ENUM('CATCH', 'DROP', 'RUN_OUT') NOT NULL,

    PRIMARY KEY (`deliveryId`, `playerId`, `action`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PlayerMatchStats` (
    `matchId` INTEGER NOT NULL,
    `playerId` INTEGER NOT NULL,
    `batted` BOOLEAN NOT NULL DEFAULT false,
    `runs` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `ballsFaced` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `out` BOOLEAN NOT NULL DEFAULT false,
    `ballsBowled` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `conceded` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `wickets` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `catches` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `drops` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `runOuts` INTEGER UNSIGNED NOT NULL DEFAULT 0,

    INDEX `PlayerMatchStats_playerId_matchId_idx`(`playerId`, `matchId`),
    PRIMARY KEY (`matchId`, `playerId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Ranking` (
    `ownerId` INTEGER NOT NULL,
    `playerId` INTEGER NOT NULL,
    `discipline` ENUM('BATTING', 'BOWLING', 'ALL_ROUNDER', 'FIELDING') NOT NULL,
    `score` SMALLINT UNSIGNED NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Ranking_ownerId_discipline_score_idx`(`ownerId`, `discipline`, `score`),
    PRIMARY KEY (`playerId`, `discipline`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShareLink` ADD CONSTRAINT `ShareLink_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShareLink` ADD CONSTRAINT `ShareLink_ownerId_matchId_fkey` FOREIGN KEY (`ownerId`, `matchId`) REFERENCES `Match`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Player` ADD CONSTRAINT `Player_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Team` ADD CONSTRAINT `Team_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeamPlayer` ADD CONSTRAINT `TeamPlayer_ownerId_teamId_fkey` FOREIGN KEY (`ownerId`, `teamId`) REFERENCES `Team`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeamPlayer` ADD CONSTRAINT `TeamPlayer_ownerId_playerId_fkey` FOREIGN KEY (`ownerId`, `playerId`) REFERENCES `Player`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Competition` ADD CONSTRAINT `Competition_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TournamentGroup` ADD CONSTRAINT `TournamentGroup_competitionId_fkey` FOREIGN KEY (`competitionId`) REFERENCES `Competition`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompetitionTeam` ADD CONSTRAINT `CompetitionTeam_ownerId_competitionId_fkey` FOREIGN KEY (`ownerId`, `competitionId`) REFERENCES `Competition`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompetitionTeam` ADD CONSTRAINT `CompetitionTeam_ownerId_teamId_fkey` FOREIGN KEY (`ownerId`, `teamId`) REFERENCES `Team`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompetitionTeam` ADD CONSTRAINT `CompetitionTeam_competitionId_groupId_fkey` FOREIGN KEY (`competitionId`, `groupId`) REFERENCES `TournamentGroup`(`competitionId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Match` ADD CONSTRAINT `Match_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Match` ADD CONSTRAINT `Match_ownerId_competitionId_fkey` FOREIGN KEY (`ownerId`, `competitionId`) REFERENCES `Competition`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchTeam` ADD CONSTRAINT `MatchTeam_ownerId_matchId_fkey` FOREIGN KEY (`ownerId`, `matchId`) REFERENCES `Match`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchTeam` ADD CONSTRAINT `MatchTeam_ownerId_teamId_fkey` FOREIGN KEY (`ownerId`, `teamId`) REFERENCES `Team`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchPlayer` ADD CONSTRAINT `MatchPlayer_ownerId_matchId_teamId_fkey` FOREIGN KEY (`ownerId`, `matchId`, `teamId`) REFERENCES `MatchTeam`(`ownerId`, `matchId`, `teamId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchPlayer` ADD CONSTRAINT `MatchPlayer_ownerId_playerId_fkey` FOREIGN KEY (`ownerId`, `playerId`) REFERENCES `Player`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Innings` ADD CONSTRAINT `Innings_matchId_fkey` FOREIGN KEY (`matchId`) REFERENCES `Match`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Innings` ADD CONSTRAINT `Innings_matchId_battingTeamId_fkey` FOREIGN KEY (`matchId`, `battingTeamId`) REFERENCES `MatchTeam`(`matchId`, `teamId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Delivery` ADD CONSTRAINT `Delivery_matchId_inningsNo_fkey` FOREIGN KEY (`matchId`, `inningsNo`) REFERENCES `Innings`(`matchId`, `number`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Delivery` ADD CONSTRAINT `Delivery_matchId_strikerId_fkey` FOREIGN KEY (`matchId`, `strikerId`) REFERENCES `MatchPlayer`(`matchId`, `playerId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Delivery` ADD CONSTRAINT `Delivery_matchId_partnerId_fkey` FOREIGN KEY (`matchId`, `partnerId`) REFERENCES `MatchPlayer`(`matchId`, `playerId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Delivery` ADD CONSTRAINT `Delivery_matchId_bowlerId_fkey` FOREIGN KEY (`matchId`, `bowlerId`) REFERENCES `MatchPlayer`(`matchId`, `playerId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Dismissal` ADD CONSTRAINT `Dismissal_matchId_deliveryId_fkey` FOREIGN KEY (`matchId`, `deliveryId`) REFERENCES `Delivery`(`matchId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Dismissal` ADD CONSTRAINT `Dismissal_matchId_playerId_fkey` FOREIGN KEY (`matchId`, `playerId`) REFERENCES `MatchPlayer`(`matchId`, `playerId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldingEvent` ADD CONSTRAINT `FieldingEvent_matchId_deliveryId_fkey` FOREIGN KEY (`matchId`, `deliveryId`) REFERENCES `Delivery`(`matchId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FieldingEvent` ADD CONSTRAINT `FieldingEvent_matchId_playerId_fkey` FOREIGN KEY (`matchId`, `playerId`) REFERENCES `MatchPlayer`(`matchId`, `playerId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PlayerMatchStats` ADD CONSTRAINT `PlayerMatchStats_matchId_playerId_fkey` FOREIGN KEY (`matchId`, `playerId`) REFERENCES `MatchPlayer`(`matchId`, `playerId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Ranking` ADD CONSTRAINT `Ranking_ownerId_playerId_fkey` FOREIGN KEY (`ownerId`, `playerId`) REFERENCES `Player`(`ownerId`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- MySQL 8 constraints that Prisma cannot express.
ALTER TABLE `Ranking` ADD CONSTRAINT score_range CHECK (score <= 1000);
ALTER TABLE `MatchTeam` ADD CONSTRAINT valid_side CHECK (side IN (1, 2));
ALTER TABLE `Match` ADD CONSTRAINT valid_overs CHECK (overs > 0);
ALTER TABLE `Competition` ADD CONSTRAINT valid_format CHECK (overs > 0 AND matchCount > 0 AND playersPerSide >= 2);
ALTER TABLE `Delivery` ADD CONSTRAINT valid_extras CHECK (
  (wides = 0 OR (noBalls = 0 AND runs = 0 AND byes = 0 AND legByes = 0))
  AND (byes = 0 OR legByes = 0)
  AND (runs = 0 OR (byes = 0 AND legByes = 0))
  AND (isBall OR runs + wides + noBalls + byes + legByes = 0)
  AND (NOT boundary OR runs IN (4, 6))
);
