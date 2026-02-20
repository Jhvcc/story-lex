-- CreateEnum
CREATE TYPE "StoryLength" AS ENUM ('short', 'medium', 'long');

-- CreateEnum
CREATE TYPE "StoryStatus" AS ENUM ('generated', 'validated', 'published', 'learned', 'fallback');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Word" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "lemma" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "partOfSpeech" TEXT,
    "frequencyRank" INTEGER,
    "definitionEn" TEXT,
    "definitionZh" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Word_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WordBook" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WordBook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WordBookWord" (
    "wordBookId" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WordBookWord_pkey" PRIMARY KEY ("wordBookId","wordId")
);

-- CreateTable
CREATE TABLE "Story" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "wordBookId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "length" "StoryLength" NOT NULL,
    "style" TEXT NOT NULL DEFAULT 'neutral',
    "status" "StoryStatus" NOT NULL DEFAULT 'generated',
    "degraded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryParagraph" (
    "id" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "paragraphIndex" INTEGER NOT NULL,
    "en" TEXT NOT NULL,
    "zh" TEXT NOT NULL,
    "highlightedWords" JSONB NOT NULL,

    CONSTRAINT "StoryParagraph_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryWord" (
    "storyId" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "sourceCategory" TEXT NOT NULL,
    "pickedWeight" DOUBLE PRECISION,

    CONSTRAINT "StoryWord_pkey" PRIMARY KEY ("storyId","wordId")
);

-- CreateTable
CREATE TABLE "UserWordProgress" (
    "userId" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "familiarityScore" INTEGER NOT NULL DEFAULT 0,
    "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "intervalDays" INTEGER NOT NULL DEFAULT 1,
    "nextReviewDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wrongCount" INTEGER NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "lastReviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserWordProgress_pkey" PRIMARY KEY ("userId","wordId")
);

-- CreateTable
CREATE TABLE "UserStoryRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "timeSpentSec" INTEGER NOT NULL,
    "completed" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserStoryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryGenerationRun" (
    "id" TEXT NOT NULL,
    "storyId" TEXT,
    "requestId" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "gate1Pass" BOOLEAN NOT NULL,
    "gate2Pass" BOOLEAN NOT NULL,
    "gate3Pass" BOOLEAN NOT NULL,
    "gate4Pass" BOOLEAN NOT NULL,
    "qualityScore" DOUBLE PRECISION,
    "finalAction" TEXT NOT NULL,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoryGenerationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "storyId" TEXT,
    "gateName" TEXT NOT NULL,
    "pass" BOOLEAN NOT NULL,
    "action" TEXT NOT NULL,
    "issues" JSONB NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserStoryFeedback" (
    "id" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "difficultyScore" INTEGER NOT NULL,
    "naturalnessScore" INTEGER NOT NULL,
    "interestScore" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserStoryFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Word_text_key" ON "Word"("text");

-- CreateIndex
CREATE INDEX "Word_level_idx" ON "Word"("level");

-- CreateIndex
CREATE INDEX "Word_frequencyRank_idx" ON "Word"("frequencyRank");

-- CreateIndex
CREATE INDEX "WordBookWord_wordId_idx" ON "WordBookWord"("wordId");

-- CreateIndex
CREATE INDEX "Story_userId_createdAt_idx" ON "Story"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Story_wordBookId_createdAt_idx" ON "Story"("wordBookId", "createdAt");

-- CreateIndex
CREATE INDEX "Story_requestId_idx" ON "Story"("requestId");

-- CreateIndex
CREATE INDEX "StoryParagraph_storyId_paragraphIndex_idx" ON "StoryParagraph"("storyId", "paragraphIndex");

-- CreateIndex
CREATE INDEX "StoryWord_wordId_idx" ON "StoryWord"("wordId");

-- CreateIndex
CREATE INDEX "UserWordProgress_nextReviewDate_idx" ON "UserWordProgress"("nextReviewDate");

-- CreateIndex
CREATE INDEX "UserStoryRecord_userId_createdAt_idx" ON "UserStoryRecord"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "StoryGenerationRun_storyId_attempt_idx" ON "StoryGenerationRun"("storyId", "attempt");

-- CreateIndex
CREATE INDEX "StoryGenerationRun_requestId_attempt_idx" ON "StoryGenerationRun"("requestId", "attempt");

-- CreateIndex
CREATE INDEX "FeedbackEvent_requestId_gateName_idx" ON "FeedbackEvent"("requestId", "gateName");

-- CreateIndex
CREATE INDEX "FeedbackEvent_storyId_idx" ON "FeedbackEvent"("storyId");

-- CreateIndex
CREATE INDEX "UserStoryFeedback_storyId_createdAt_idx" ON "UserStoryFeedback"("storyId", "createdAt");

-- CreateIndex
CREATE INDEX "UserStoryFeedback_userId_createdAt_idx" ON "UserStoryFeedback"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "WordBookWord" ADD CONSTRAINT "WordBookWord_wordBookId_fkey" FOREIGN KEY ("wordBookId") REFERENCES "WordBook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WordBookWord" ADD CONSTRAINT "WordBookWord_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "Word"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_wordBookId_fkey" FOREIGN KEY ("wordBookId") REFERENCES "WordBook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryParagraph" ADD CONSTRAINT "StoryParagraph_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryWord" ADD CONSTRAINT "StoryWord_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryWord" ADD CONSTRAINT "StoryWord_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "Word"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserWordProgress" ADD CONSTRAINT "UserWordProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserWordProgress" ADD CONSTRAINT "UserWordProgress_wordId_fkey" FOREIGN KEY ("wordId") REFERENCES "Word"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoryRecord" ADD CONSTRAINT "UserStoryRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoryRecord" ADD CONSTRAINT "UserStoryRecord_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryGenerationRun" ADD CONSTRAINT "StoryGenerationRun_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackEvent" ADD CONSTRAINT "FeedbackEvent_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoryFeedback" ADD CONSTRAINT "UserStoryFeedback_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoryFeedback" ADD CONSTRAINT "UserStoryFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
