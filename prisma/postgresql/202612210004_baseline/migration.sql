BEGIN;
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Format" AS ENUM ('SERIES', 'GROUPS', 'ROUND_ROBIN', 'DOUBLE_ROBIN', 'KNOCKOUT');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('SCHEDULED', 'LIVE', 'INTERVAL', 'FINISHED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "Discipline" AS ENUM ('BATTING', 'BOWLING', 'ALL_ROUNDER', 'FIELDING');

-- CreateEnum
CREATE TYPE "ExitKind" AS ENUM ('CAUGHT', 'LBW', 'BOWLED', 'RUN_OUT', 'HIT_WICKET', 'RETIRED_OUT', 'RETIRED_HURT');

-- CreateEnum
CREATE TYPE "FieldAction" AS ENUM ('CATCH', 'DROP', 'RUN_OUT');

-- CreateEnum
CREATE TYPE "PlayerRole" AS ENUM ('BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER', 'FIELDER');

-- CreateEnum
CREATE TYPE "MatchFormat" AS ENUM ('T5', 'T10', 'T20', 'ODI', 'CUSTOM');

-- CreateEnum
CREATE TYPE "TossDecision" AS ENUM ('BAT', 'BOWL');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "passwordHash" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "googleId" VARCHAR(255),
    "displayName" VARCHAR(80),
    "avatar" BYTEA,
    "avatarUrl" TEXT,
    "avatarPublicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" CHAR(36) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "device" TEXT NOT NULL DEFAULT 'Unknown browser',
    "tokenHash" CHAR(64) NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "LoginEvent" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "device" TEXT NOT NULL,
    "method" TEXT NOT NULL,

    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailChallenge" (
    "key" CHAR(64) NOT NULL,
    "userId" INTEGER,
    "hash" CHAR(64) NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EmailChallenge_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "AuthLimit" (
    "key" CHAR(64) NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "AuthLimit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ShareLink" (
    "tokenHash" CHAR(64) NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "matchId" INTEGER,
    "rankings" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" SERIAL NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "role" "PlayerRole" NOT NULL DEFAULT 'ALL_ROUNDER',
    "avatar" BYTEA,
    "avatarUrl" TEXT,
    "avatarPublicId" TEXT,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" SERIAL NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamPlayer" (
    "ownerId" INTEGER NOT NULL,
    "teamId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,

    CONSTRAINT "TeamPlayer_pkey" PRIMARY KEY ("teamId","playerId")
);

-- CreateTable
CREATE TABLE "Competition" (
    "id" SERIAL NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "format" "Format" NOT NULL,
    "matchCount" INTEGER NOT NULL,
    "overs" INTEGER NOT NULL,
    "playersPerSide" INTEGER NOT NULL,
    "points" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentGroup" (
    "id" SERIAL NOT NULL,
    "competitionId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "TournamentGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompetitionTeam" (
    "squad" JSONB,
    "ownerId" INTEGER NOT NULL,
    "competitionId" INTEGER NOT NULL,
    "teamId" INTEGER NOT NULL,
    "groupId" INTEGER,

    CONSTRAINT "CompetitionTeam_pkey" PRIMARY KEY ("competitionId","teamId")
);

-- CreateTable
CREATE TABLE "Fixture" (
    "stage" INTEGER NOT NULL DEFAULT 0,
    "label" TEXT,
    "competitionId" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "homeId" INTEGER NOT NULL,
    "awayId" INTEGER NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "venue" TEXT NOT NULL,
    "format" "MatchFormat" NOT NULL,
    "overs" INTEGER NOT NULL,
    "abandoned" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Fixture_pkey" PRIMARY KEY ("competitionId","number")
);

-- CreateTable
CREATE TABLE "Match" (
    "id" SERIAL NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "competitionId" INTEGER,
    "number" INTEGER,
    "overs" INTEGER NOT NULL,
    "format" "MatchFormat" NOT NULL DEFAULT 'CUSTOM',
    "ballsPerOver" INTEGER NOT NULL DEFAULT 6,
    "widePenalty" INTEGER NOT NULL DEFAULT 1,
    "noBallPenalty" INTEGER NOT NULL DEFAULT 1,
    "freeHit" BOOLEAN NOT NULL DEFAULT true,
    "bowlerLimit" INTEGER,
    "lastMan" BOOLEAN NOT NULL DEFAULT false,
    "tossSide" INTEGER,
    "decision" "TossDecision",
    "virtualToss" BOOLEAN NOT NULL DEFAULT false,
    "superOver" BOOLEAN NOT NULL DEFAULT false,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "tournament" BOOLEAN NOT NULL DEFAULT false,
    "scheduledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" "Status" NOT NULL DEFAULT 'SCHEDULED',
    "result" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoreChange" (
    "matchId" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL,
    "command" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScoreChange_pkey" PRIMARY KEY ("matchId","revision")
);

-- CreateTable
CREATE TABLE "MatchTeam" (
    "ownerId" INTEGER NOT NULL,
    "matchId" INTEGER NOT NULL,
    "teamId" INTEGER NOT NULL,
    "side" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "MatchTeam_pkey" PRIMARY KEY ("matchId","teamId")
);

-- CreateTable
CREATE TABLE "MatchPlayer" (
    "ownerId" INTEGER NOT NULL,
    "matchId" INTEGER NOT NULL,
    "teamId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "MatchPlayer_pkey" PRIMARY KEY ("matchId","playerId")
);

-- CreateTable
CREATE TABLE "Innings" (
    "matchId" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "battingTeamId" INTEGER NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "Innings_pkey" PRIMARY KEY ("matchId","number")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" SERIAL NOT NULL,
    "matchId" INTEGER NOT NULL,
    "inningsNo" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL,
    "requestId" CHAR(36) NOT NULL,
    "strikerId" INTEGER NOT NULL,
    "partnerId" INTEGER,
    "bowlerId" INTEGER NOT NULL,
    "isBall" BOOLEAN NOT NULL DEFAULT true,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "wides" INTEGER NOT NULL DEFAULT 0,
    "noBalls" INTEGER NOT NULL DEFAULT 0,
    "byes" INTEGER NOT NULL DEFAULT 0,
    "legByes" INTEGER NOT NULL DEFAULT 0,
    "boundary" BOOLEAN NOT NULL DEFAULT false,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dismissal" (
    "deliveryId" INTEGER NOT NULL,
    "matchId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "kind" "ExitKind" NOT NULL,

    CONSTRAINT "Dismissal_pkey" PRIMARY KEY ("deliveryId")
);

-- CreateTable
CREATE TABLE "FieldingEvent" (
    "deliveryId" INTEGER NOT NULL,
    "matchId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "action" "FieldAction" NOT NULL,

    CONSTRAINT "FieldingEvent_pkey" PRIMARY KEY ("deliveryId","playerId","action")
);

-- CreateTable
CREATE TABLE "PlayerMatchStats" (
    "matchId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "batted" BOOLEAN NOT NULL DEFAULT false,
    "runs" INTEGER NOT NULL DEFAULT 0,
    "ballsFaced" INTEGER NOT NULL DEFAULT 0,
    "out" BOOLEAN NOT NULL DEFAULT false,
    "ballsBowled" INTEGER NOT NULL DEFAULT 0,
    "conceded" INTEGER NOT NULL DEFAULT 0,
    "wickets" INTEGER NOT NULL DEFAULT 0,
    "catches" INTEGER NOT NULL DEFAULT 0,
    "drops" INTEGER NOT NULL DEFAULT 0,
    "runOuts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlayerMatchStats_pkey" PRIMARY KEY ("matchId","playerId")
);

-- CreateTable
CREATE TABLE "Ranking" (
    "ownerId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "discipline" "Discipline" NOT NULL,
    "score" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ranking_pkey" PRIMARY KEY ("playerId","discipline")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_id_key" ON "Session"("id");

-- CreateIndex
CREATE INDEX "Session_userId_expiresAt_idx" ON "Session"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "LoginEvent_userId_createdAt_idx" ON "LoginEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AuthLimit_expires_idx" ON "AuthLimit"("expires");

-- CreateIndex
CREATE INDEX "Player_ownerId_name_idx" ON "Player"("ownerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Player_ownerId_id_key" ON "Player"("ownerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Team_ownerId_id_key" ON "Team"("ownerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Team_ownerId_name_key" ON "Team"("ownerId", "name");

-- CreateIndex
CREATE INDEX "Competition_ownerId_createdAt_idx" ON "Competition"("ownerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Competition_ownerId_id_key" ON "Competition"("ownerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentGroup_competitionId_id_key" ON "TournamentGroup"("competitionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentGroup_competitionId_name_key" ON "TournamentGroup"("competitionId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionTeam_ownerId_competitionId_teamId_key" ON "CompetitionTeam"("ownerId", "competitionId", "teamId");

-- CreateIndex
CREATE INDEX "Match_ownerId_scheduledAt_idx" ON "Match"("ownerId", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "Match_ownerId_id_key" ON "Match"("ownerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Match_competitionId_number_key" ON "Match"("competitionId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "MatchTeam_matchId_side_key" ON "MatchTeam"("matchId", "side");

-- CreateIndex
CREATE UNIQUE INDEX "MatchTeam_ownerId_matchId_teamId_key" ON "MatchTeam"("ownerId", "matchId", "teamId");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_requestId_key" ON "Delivery"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_matchId_inningsNo_sequence_key" ON "Delivery"("matchId", "inningsNo", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_matchId_id_key" ON "Delivery"("matchId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Dismissal_matchId_deliveryId_key" ON "Dismissal"("matchId", "deliveryId");

-- CreateIndex
CREATE INDEX "PlayerMatchStats_playerId_matchId_idx" ON "PlayerMatchStats"("playerId", "matchId");

-- CreateIndex
CREATE INDEX "Ranking_ownerId_discipline_score_idx" ON "Ranking"("ownerId", "discipline", "score");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginEvent" ADD CONSTRAINT "LoginEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareLink" ADD CONSTRAINT "ShareLink_ownerId_matchId_fkey" FOREIGN KEY ("ownerId", "matchId") REFERENCES "Match"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamPlayer" ADD CONSTRAINT "TeamPlayer_ownerId_teamId_fkey" FOREIGN KEY ("ownerId", "teamId") REFERENCES "Team"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamPlayer" ADD CONSTRAINT "TeamPlayer_ownerId_playerId_fkey" FOREIGN KEY ("ownerId", "playerId") REFERENCES "Player"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentGroup" ADD CONSTRAINT "TournamentGroup_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionTeam" ADD CONSTRAINT "CompetitionTeam_ownerId_competitionId_fkey" FOREIGN KEY ("ownerId", "competitionId") REFERENCES "Competition"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionTeam" ADD CONSTRAINT "CompetitionTeam_ownerId_teamId_fkey" FOREIGN KEY ("ownerId", "teamId") REFERENCES "Team"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitionTeam" ADD CONSTRAINT "CompetitionTeam_competitionId_groupId_fkey" FOREIGN KEY ("competitionId", "groupId") REFERENCES "TournamentGroup"("competitionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_ownerId_competitionId_fkey" FOREIGN KEY ("ownerId", "competitionId") REFERENCES "Competition"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreChange" ADD CONSTRAINT "ScoreChange_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchTeam" ADD CONSTRAINT "MatchTeam_ownerId_matchId_fkey" FOREIGN KEY ("ownerId", "matchId") REFERENCES "Match"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchTeam" ADD CONSTRAINT "MatchTeam_ownerId_teamId_fkey" FOREIGN KEY ("ownerId", "teamId") REFERENCES "Team"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPlayer" ADD CONSTRAINT "MatchPlayer_ownerId_matchId_teamId_fkey" FOREIGN KEY ("ownerId", "matchId", "teamId") REFERENCES "MatchTeam"("ownerId", "matchId", "teamId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPlayer" ADD CONSTRAINT "MatchPlayer_ownerId_playerId_fkey" FOREIGN KEY ("ownerId", "playerId") REFERENCES "Player"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_matchId_battingTeamId_fkey" FOREIGN KEY ("matchId", "battingTeamId") REFERENCES "MatchTeam"("matchId", "teamId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_matchId_inningsNo_fkey" FOREIGN KEY ("matchId", "inningsNo") REFERENCES "Innings"("matchId", "number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_matchId_strikerId_fkey" FOREIGN KEY ("matchId", "strikerId") REFERENCES "MatchPlayer"("matchId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_matchId_partnerId_fkey" FOREIGN KEY ("matchId", "partnerId") REFERENCES "MatchPlayer"("matchId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_matchId_bowlerId_fkey" FOREIGN KEY ("matchId", "bowlerId") REFERENCES "MatchPlayer"("matchId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dismissal" ADD CONSTRAINT "Dismissal_matchId_deliveryId_fkey" FOREIGN KEY ("matchId", "deliveryId") REFERENCES "Delivery"("matchId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dismissal" ADD CONSTRAINT "Dismissal_matchId_playerId_fkey" FOREIGN KEY ("matchId", "playerId") REFERENCES "MatchPlayer"("matchId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldingEvent" ADD CONSTRAINT "FieldingEvent_matchId_deliveryId_fkey" FOREIGN KEY ("matchId", "deliveryId") REFERENCES "Delivery"("matchId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldingEvent" ADD CONSTRAINT "FieldingEvent_matchId_playerId_fkey" FOREIGN KEY ("matchId", "playerId") REFERENCES "MatchPlayer"("matchId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerMatchStats" ADD CONSTRAINT "PlayerMatchStats_matchId_playerId_fkey" FOREIGN KEY ("matchId", "playerId") REFERENCES "MatchPlayer"("matchId", "playerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ranking" ADD CONSTRAINT "Ranking_ownerId_playerId_fkey" FOREIGN KEY ("ownerId", "playerId") REFERENCES "Player"("ownerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve cricket invariants and the ranges of the previous unsigned columns.
ALTER TABLE "Ranking" ADD CONSTRAINT score_range CHECK (score BETWEEN 0 AND 1000);
ALTER TABLE "MatchTeam" ADD CONSTRAINT valid_side CHECK (side IN (1,2));
ALTER TABLE "Match" ADD CONSTRAINT valid_overs CHECK (overs BETWEEN 1 AND 65535 AND number BETWEEN 0 AND 65535),
 ADD CONSTRAINT valid_toss CHECK (("tossSide" IS NULL AND decision IS NULL) OR
   ("tossSide" IS NOT NULL AND "tossSide" IN (1,2) AND decision IS NOT NULL)),
 ADD CONSTRAINT valid_rules CHECK ("ballsPerOver" BETWEEN 1 AND 255 AND "widePenalty" BETWEEN 1 AND 255
   AND "noBallPenalty" BETWEEN 1 AND 255 AND ("bowlerLimit" IS NULL OR "bowlerLimit" BETWEEN 1 AND overs));
ALTER TABLE "Competition" ADD CONSTRAINT valid_format CHECK (overs BETWEEN 1 AND 65535
   AND "matchCount" BETWEEN 1 AND 65535 AND "playersPerSide" BETWEEN 2 AND 65535);
ALTER TABLE "Fixture" ADD CONSTRAINT valid_fixture CHECK ("homeId" <> "awayId"
   AND overs BETWEEN 1 AND 65535 AND number BETWEEN 1 AND 65535);
ALTER TABLE "Innings" ADD CONSTRAINT innings_range CHECK (number BETWEEN 0 AND 255);
ALTER TABLE "Delivery" ADD CONSTRAINT delivery_range CHECK ("inningsNo" BETWEEN 0 AND 255
   AND sequence >= 0 AND runs BETWEEN 0 AND 255 AND wides BETWEEN 0 AND 255
   AND "noBalls" BETWEEN 0 AND 255 AND byes BETWEEN 0 AND 255 AND "legByes" BETWEEN 0 AND 255),
 ADD CONSTRAINT valid_extras CHECK (
   (wides = 0 OR ("noBalls" = 0 AND runs = 0 AND byes = 0 AND "legByes" = 0))
   AND (byes = 0 OR "legByes" = 0)
   AND (runs = 0 OR (byes = 0 AND "legByes" = 0))
   AND ("isBall" OR runs + wides + "noBalls" + byes + "legByes" = 0)
   AND (NOT boundary OR runs IN (4,6)));
ALTER TABLE "PlayerMatchStats" ADD CONSTRAINT stats_range CHECK (
   LEAST(runs,"ballsFaced","ballsBowled",conceded,wickets,catches,drops,"runOuts") >= 0);

-- The former MySQL collation rejected duplicates differing only in case.
CREATE UNIQUE INDEX team_name_ci ON "Team" ("ownerId",lower(name));
CREATE UNIQUE INDEX group_name_ci ON "TournamentGroup" ("competitionId",lower(name));
CREATE UNIQUE INDEX email_ci ON "User" (lower(email));

-- A Cloudinary reference must be complete. Local WebP uploads remain usable during transition.
ALTER TABLE "Player" ADD CONSTRAINT player_avatar CHECK (
 ("avatarUrl" IS NULL AND "avatarPublicId" IS NULL) OR
 (avatar IS NULL AND "avatarPublicId" IS NOT NULL AND "avatarUrl" IS NOT NULL AND "avatarUrl" LIKE 'https://res.cloudinary.com/%'));
ALTER TABLE "User" ADD CONSTRAINT user_avatar CHECK (
 ("avatarUrl" IS NULL AND "avatarPublicId" IS NULL) OR
 (avatar IS NULL AND "avatarPublicId" IS NOT NULL AND "avatarUrl" IS NOT NULL AND "avatarUrl" LIKE 'https://res.cloudinary.com/%'));
COMMIT;
