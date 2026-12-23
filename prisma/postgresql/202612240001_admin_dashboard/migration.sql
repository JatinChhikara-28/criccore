ALTER TABLE "User" ADD COLUMN "suspendedAt" TIMESTAMP(3);

CREATE TABLE "BackupStatus" (
  "operation" TEXT PRIMARY KEY,
  "snapshotAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3) NOT NULL,
  "succeeded" BOOLEAN NOT NULL
);
