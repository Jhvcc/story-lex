-- Create enums
CREATE TYPE "DictionarySource" AS ENUM ('kaikki_open', 'dictionaryapi_free', 'oxford_licensed', 'cambridge_licensed');
CREATE TYPE "DictionarySyncTrigger" AS ENUM ('manual', 'scheduled', 'on_demand');
CREATE TYPE "DictionarySyncStatus" AS ENUM ('running', 'success', 'failed');
CREATE TYPE "UserRole" AS ENUM ('user', 'admin');
CREATE TYPE "UserStatus" AS ENUM ('pending', 'active', 'blocked');
CREATE TYPE "AccessRequestStatus" AS ENUM ('pending', 'approved', 'rejected');

-- Alter user table
ALTER TABLE "User"
  ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'user',
  ADD COLUMN "status" "UserStatus" NOT NULL DEFAULT 'pending',
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "lastLoginAt" TIMESTAMP(3);

-- Create dictionary table
CREATE TABLE "DictionaryEntry" (
  "id" TEXT NOT NULL,
  "wordId" TEXT NOT NULL,
  "source" "DictionarySource" NOT NULL,
  "headword" TEXT NOT NULL,
  "phoneticIpa" TEXT,
  "audioUrl" TEXT,
  "partOfSpeech" TEXT,
  "definitionsZh" JSONB NOT NULL,
  "definitionsEn" JSONB NOT NULL,
  "examples" JSONB,
  "sourceUrl" TEXT,
  "sourceLicense" TEXT,
  "sourceUpdatedAt" TIMESTAMP(3),
  "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "DictionaryEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DictionaryEntry_wordId_source_key" ON "DictionaryEntry"("wordId", "source");
CREATE INDEX "DictionaryEntry_headword_idx" ON "DictionaryEntry"("headword");
CREATE INDEX "DictionaryEntry_isPrimary_idx" ON "DictionaryEntry"("isPrimary");

ALTER TABLE "DictionaryEntry"
  ADD CONSTRAINT "DictionaryEntry_wordId_fkey"
  FOREIGN KEY ("wordId") REFERENCES "Word"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create dictionary sync run table
CREATE TABLE "DictionarySyncRun" (
  "id" TEXT NOT NULL,
  "trigger" "DictionarySyncTrigger" NOT NULL,
  "status" "DictionarySyncStatus" NOT NULL,
  "totalWords" INTEGER NOT NULL DEFAULT 0,
  "updatedCount" INTEGER NOT NULL DEFAULT 0,
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "errorSummary" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DictionarySyncRun_pkey" PRIMARY KEY ("id")
);

-- Create invitation table
CREATE TABLE "Invitation" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdByUserId" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Invitation_email_idx" ON "Invitation"("email");
CREATE INDEX "Invitation_expiresAt_idx" ON "Invitation"("expiresAt");

ALTER TABLE "Invitation"
  ADD CONSTRAINT "Invitation_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Create access request table
CREATE TABLE "AccessRequest" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "status" "AccessRequestStatus" NOT NULL DEFAULT 'pending',
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByUserId" TEXT,
  "rejectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AccessRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccessRequest_email_key" ON "AccessRequest"("email");

ALTER TABLE "AccessRequest"
  ADD CONSTRAINT "AccessRequest_reviewedByUserId_fkey"
  FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create magic link token table
CREATE TABLE "MagicLinkToken" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "invitationId" TEXT,

  CONSTRAINT "MagicLinkToken_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MagicLinkToken_email_expiresAt_idx" ON "MagicLinkToken"("email", "expiresAt");

ALTER TABLE "MagicLinkToken"
  ADD CONSTRAINT "MagicLinkToken_invitationId_fkey"
  FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create auth session table
CREATE TABLE "AuthSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sessionTokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),

  CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuthSession_sessionTokenHash_idx" ON "AuthSession"("sessionTokenHash");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");
CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");

ALTER TABLE "AuthSession"
  ADD CONSTRAINT "AuthSession_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
