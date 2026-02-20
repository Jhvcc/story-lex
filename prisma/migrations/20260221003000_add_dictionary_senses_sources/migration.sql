ALTER TYPE "DictionarySource" ADD VALUE IF NOT EXISTS 'aictionary_open';
ALTER TYPE "DictionarySource" ADD VALUE IF NOT EXISTS 'remix_webp_ocr';

ALTER TABLE "DictionaryEntry"
  ADD COLUMN IF NOT EXISTS "senses" JSONB;

CREATE INDEX IF NOT EXISTS "DictionaryEntry_source_idx" ON "DictionaryEntry"("source");
