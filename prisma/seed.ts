import { createHash } from "crypto";
import { readFile } from "fs/promises";
import path from "path";

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const createPrismaClient = () => {
  const databaseUrl = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/storylex";
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter });
};

const prisma = createPrismaClient();

const SEED_USER_ID = process.env.SEED_USER_ID ?? "seed_user";
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const DATA_DIR = path.join(process.cwd(), "data", "wordbooks");
const MANIFEST_PATH = path.join(DATA_DIR, "manifest.json");
const NORMALIZED_DIR = path.join(process.cwd(), "data", "sources", "normalized");
const MERGED_LEXICON_PATH = path.join(NORMALIZED_DIR, "merged_lexicon.json");

type ManifestEntry = {
  id: string;
  name: string;
  description?: string;
  file: string;
  isSystem?: boolean;
  defaultLevel: string;
  tag?: string;
};

type ParsedWord = {
  text: string;
  lemma: string;
  level: string;
  partOfSpeech: string | null;
  definitionZh: string;
  definitionEn: string;
  explicitDefinition: boolean;
};

type LoadStats = {
  totalLines: number;
  validLines: number;
  skippedEmptyOrComment: number;
  skippedInvalid: number;
  invalidLevelFallbackCount: number;
  duplicateInBookCount: number;
};

type MergedSense = {
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  examples: string[];
};

type MergedEntry = {
  text: string;
  lemma?: string;
  level?: string;
  partOfSpeech?: string | null;
  pronunciation?: string | null;
  definitionsEn?: string[];
  definitionsZh?: string[];
  senses?: MergedSense[];
  sourceCoverage?: string[];
  ocrCount?: number;
};

const VALID_LEVELS = new Set(["A1", "A2", "B1", "B2", "C1", "C2"]);
const LEVEL_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"];

const normalizeWord = (value: string): string => {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^a-z'\- ]/g, "")
    .trim();
};

const toStableWordId = (text: string): string => {
  const hash = createHash("sha1").update(text).digest("hex").slice(0, 12);
  return `w_${hash}`;
};

const normalizeLevel = (value: string, fallback: string): { level: string; fallbackUsed: boolean } => {
  const upper = value.trim().toUpperCase();
  if (VALID_LEVELS.has(upper)) {
    return { level: upper, fallbackUsed: false };
  }

  const fallbackUpper = fallback.trim().toUpperCase();
  if (VALID_LEVELS.has(fallbackUpper)) {
    return { level: fallbackUpper, fallbackUsed: true };
  }

  return { level: "B1", fallbackUsed: true };
};

const pickHigherLevel = (current: string, incoming: string): string => {
  const currentIndex = LEVEL_ORDER.indexOf(current);
  const incomingIndex = LEVEL_ORDER.indexOf(incoming);
  if (incomingIndex > currentIndex) {
    return incoming;
  }
  return current;
};

const mergeWord = (existing: ParsedWord, incoming: ParsedWord): ParsedWord => {
  return {
    text: existing.text,
    lemma: existing.lemma || incoming.lemma,
    level: pickHigherLevel(existing.level, incoming.level),
    partOfSpeech: existing.partOfSpeech ?? incoming.partOfSpeech,
    definitionZh:
      incoming.explicitDefinition && !existing.explicitDefinition ? incoming.definitionZh : existing.definitionZh,
    definitionEn:
      incoming.explicitDefinition && !existing.explicitDefinition ? incoming.definitionEn : existing.definitionEn,
    explicitDefinition: existing.explicitDefinition || incoming.explicitDefinition,
  };
};

const parseWordLine = (
  line: string,
  fallbackLevel: string,
  bookName: string,
): { word?: ParsedWord; skipped?: boolean; invalidLevelFallback?: boolean } => {
  const trimmed = line.trim();

  if (!trimmed || trimmed.startsWith("#")) {
    return { skipped: true };
  }

  const fields = trimmed.split("|").map((item) => item.trim());
  const wordRaw = fields[0] ?? "";
  const normalizedText = normalizeWord(wordRaw);

  if (!normalizedText || !/[a-z]/.test(normalizedText)) {
    return { skipped: true };
  }

  const lemma = normalizeWord(fields[1] ?? "") || normalizedText;
  const { level, fallbackUsed } = normalizeLevel(fields[2] ?? "", fallbackLevel);
  const partOfSpeech = fields[3] ? fields[3] : null;
  const hasDefinitionInput = Boolean((fields[4] && fields[4].trim()) || (fields[5] && fields[5].trim()));

  const definitionZh =
    fields[4] && fields[4].trim().length > 0
      ? fields[4]
      : `${normalizedText}（${bookName}词汇）`;
  const definitionEn =
    fields[5] && fields[5].trim().length > 0
      ? fields[5]
      : `${bookName} vocabulary term: ${normalizedText}`;

  return {
    word: {
      text: normalizedText,
      lemma,
      level,
      partOfSpeech,
      definitionZh,
      definitionEn,
      explicitDefinition: hasDefinitionInput,
    },
    invalidLevelFallback: fallbackUsed && Boolean(fields[2]?.trim()),
  };
};

const loadManifest = async (): Promise<ManifestEntry[]> => {
  const raw = await readFile(MANIFEST_PATH, "utf8").catch(() => {
    throw new Error(`MISSING_WORDBOOK_FILE:${MANIFEST_PATH}`);
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`INVALID_WORDBOOK_MANIFEST:${MANIFEST_PATH}`);
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(`INVALID_WORDBOOK_MANIFEST:${MANIFEST_PATH}`);
  }

  const seenIds = new Set<string>();
  const seenFiles = new Set<string>();
  const manifest: ManifestEntry[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== "object") {
      throw new Error(`INVALID_WORDBOOK_MANIFEST_ITEM:${MANIFEST_PATH}`);
    }

    const id = String((item as ManifestEntry).id ?? "").trim();
    const name = String((item as ManifestEntry).name ?? "").trim();
    const file = String((item as ManifestEntry).file ?? "").trim();
    const defaultLevel = String((item as ManifestEntry).defaultLevel ?? "").trim();

    if (!id || !name || !file || !defaultLevel) {
      throw new Error(`INVALID_WORDBOOK_MANIFEST_ITEM:${MANIFEST_PATH}`);
    }

    if (seenIds.has(id) || seenFiles.has(file)) {
      throw new Error(`DUPLICATE_WORDBOOK_MANIFEST_ENTRY:${id}`);
    }

    seenIds.add(id);
    seenFiles.add(file);

    manifest.push({
      id,
      name,
      description: (item as ManifestEntry).description,
      file,
      defaultLevel,
      isSystem: (item as ManifestEntry).isSystem ?? true,
      tag: (item as ManifestEntry).tag,
    });
  }

  return manifest;
};

const loadBookWords = async (book: ManifestEntry): Promise<{ words: Map<string, ParsedWord>; stats: LoadStats }> => {
  const filePath = path.join(DATA_DIR, book.file);
  const raw = await readFile(filePath, "utf8").catch(() => {
    throw new Error(`MISSING_WORDBOOK_FILE:${book.file}`);
  });

  const lines = raw.split(/\r?\n/);
  const words = new Map<string, ParsedWord>();

  const stats: LoadStats = {
    totalLines: lines.length,
    validLines: 0,
    skippedEmptyOrComment: 0,
    skippedInvalid: 0,
    invalidLevelFallbackCount: 0,
    duplicateInBookCount: 0,
  };

  for (const line of lines) {
    const parsed = parseWordLine(line, book.defaultLevel, book.name);

    if (parsed.skipped) {
      if (!line.trim() || line.trim().startsWith("#")) {
        stats.skippedEmptyOrComment += 1;
      } else {
        stats.skippedInvalid += 1;
      }
      continue;
    }

    if (!parsed.word) {
      stats.skippedInvalid += 1;
      continue;
    }

    if (parsed.invalidLevelFallback) {
      stats.invalidLevelFallbackCount += 1;
    }

    const existing = words.get(parsed.word.text);
    if (existing) {
      stats.duplicateInBookCount += 1;
      words.set(parsed.word.text, mergeWord(existing, parsed.word));
      continue;
    }

    words.set(parsed.word.text, parsed.word);
    stats.validLines += 1;
  }

  if (words.size < 100) {
    console.warn(`[seed] LOW_WORD_COUNT:${book.id}:${words.size}`);
  }

  if (stats.invalidLevelFallbackCount > 0) {
    console.warn(`[seed] INVALID_LEVEL_FALLBACK:${book.id}:${stats.invalidLevelFallbackCount}`);
  }

  return { words, stats };
};

const sanitizeStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
};

const sanitizeSenses = (value: unknown): MergedSense[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const senses: MergedSense[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const raw = item as Record<string, unknown>;
    const partOfSpeech =
      typeof raw.partOfSpeech === "string" && raw.partOfSpeech.trim().length > 0 ? raw.partOfSpeech.trim() : null;
    const definitionsEn = sanitizeStringArray(raw.definitionsEn);
    const definitionsZh = sanitizeStringArray(raw.definitionsZh);
    const examples = sanitizeStringArray(raw.examples);
    if (definitionsEn.length === 0 && definitionsZh.length === 0) {
      continue;
    }
    senses.push({
      partOfSpeech,
      definitionsEn,
      definitionsZh,
      examples,
    });
  }

  return senses;
};

const loadMergedLexicon = async (): Promise<Map<string, MergedEntry>> => {
  const raw = await readFile(MERGED_LEXICON_PATH, "utf8").catch(() => "");
  if (!raw) {
    console.warn(`[seed] merged lexicon not found at ${MERGED_LEXICON_PATH}, fallback to wordbook text only`);
    return new Map();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn(`[seed] invalid merged lexicon JSON, fallback to wordbook text only`);
    return new Map();
  }

  const records = Array.isArray((parsed as { entries?: unknown[] }).entries)
    ? ((parsed as { entries: unknown[] }).entries ?? [])
    : [];

  const result = new Map<string, MergedEntry>();

  for (const item of records) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const rawEntry = item as Record<string, unknown>;
    const normalizedText = normalizeWord(String(rawEntry.text ?? ""));
    if (!normalizedText) {
      continue;
    }

    const sourceCoverage = sanitizeStringArray(rawEntry.sourceCoverage);
    const definitionsEn = sanitizeStringArray(rawEntry.definitionsEn);
    const definitionsZh = sanitizeStringArray(rawEntry.definitionsZh);
    const senses = sanitizeSenses(rawEntry.senses);

    result.set(normalizedText, {
      text: normalizedText,
      lemma: normalizeWord(String(rawEntry.lemma ?? "")) || normalizedText,
      level: String(rawEntry.level ?? "").trim().toUpperCase(),
      partOfSpeech: typeof rawEntry.partOfSpeech === "string" ? rawEntry.partOfSpeech.trim() : null,
      pronunciation: typeof rawEntry.pronunciation === "string" ? rawEntry.pronunciation.trim() : null,
      definitionsEn,
      definitionsZh,
      senses,
      sourceCoverage,
      ocrCount: typeof rawEntry.ocrCount === "number" ? rawEntry.ocrCount : undefined,
    });
  }

  console.log(`[seed] loaded merged lexicon entries=${result.size}`);
  return result;
};

async function main() {
  const manifest = await loadManifest();
  const mergedLexicon = await loadMergedLexicon();

  const allWords = new Map<string, ParsedWord>();
  const wordsByBook = new Map<string, Set<string>>();

  for (const book of manifest) {
    const { words, stats } = await loadBookWords(book);
    console.log(
      `[seed] loaded ${book.id}: valid=${words.size}, total=${stats.totalLines}, dup=${stats.duplicateInBookCount}, skipped=${stats.skippedEmptyOrComment + stats.skippedInvalid}`,
    );

    wordsByBook.set(book.id, new Set(words.keys()));

    for (const word of words.values()) {
      const existing = allWords.get(word.text);
      if (!existing) {
        allWords.set(word.text, word);
      } else {
        allWords.set(word.text, mergeWord(existing, word));
      }
    }
  }

  await prisma.user.upsert({
    where: { id: SEED_USER_ID },
    update: { name: "Seed User", status: "active", role: "admin" },
    create: {
      id: SEED_USER_ID,
      name: "Seed User",
      email: "seed@storylex.local",
      status: "active",
      role: "admin",
      emailVerifiedAt: new Date(),
    },
  });

  for (const email of ADMIN_EMAILS) {
    await prisma.user.upsert({
      where: { email },
      update: {
        role: "admin",
        status: "active",
      },
      create: {
        id: `admin_${email.replace(/[^a-z0-9]/g, "_")}`,
        email,
        name: email.split("@")[0] || "Admin",
        role: "admin",
        status: "active",
        emailVerifiedAt: new Date(),
      },
    });
  }

  const manifestIds = manifest.map((item) => item.id);

  await prisma.wordBook.updateMany({
    where: {
      isSystem: true,
      id: {
        notIn: manifestIds,
      },
    },
    data: {
      isSystem: false,
    },
  });

  for (const book of manifest) {
    await prisma.wordBook.upsert({
      where: { id: book.id },
      update: {
        name: book.name,
        description: book.description,
        isSystem: book.isSystem ?? true,
      },
      create: {
        id: book.id,
        name: book.name,
        description: book.description,
        isSystem: book.isSystem ?? true,
      },
    });
  }

  const orderedWords = Array.from(allWords.values()).sort((a, b) => a.text.localeCompare(b.text));
  const wordIdByText = new Map<string, string>();

  const BATCH_SIZE = 200;
  for (let batchStart = 0; batchStart < orderedWords.length; batchStart += BATCH_SIZE) {
    const batch = orderedWords.slice(batchStart, batchStart + BATCH_SIZE);

    await prisma.$transaction(
      async (tx) => {
        for (let i = 0; i < batch.length; i += 1) {
          const word = batch[i]!;
          const index = batchStart + i;
          const merged = mergedLexicon.get(word.text);
          const frequencyRank = index + 1;
          const level = normalizeLevel(merged?.level ?? word.level, word.level).level;
          const partOfSpeech = merged?.partOfSpeech ?? word.partOfSpeech;
          const definitionEn = merged?.definitionsEn?.[0] ?? word.definitionEn;
          const definitionZh = merged?.definitionsZh?.[0] ?? word.definitionZh;

          const saved = await tx.word.upsert({
            where: { text: word.text },
            update: {
              lemma: word.lemma,
              level,
              partOfSpeech,
              frequencyRank,
              definitionEn,
              definitionZh,
            },
            create: {
              id: toStableWordId(word.text),
              text: word.text,
              lemma: word.lemma,
              level,
              partOfSpeech,
              phoneticIpa: null,
              frequencyRank,
              definitionEn,
              definitionZh,
            },
          });

          wordIdByText.set(word.text, saved.id);

          const sourceCoverage = new Set(merged?.sourceCoverage ?? []);
          const hasAictionary = sourceCoverage.has("aictionary_open");
          const hasRemix = sourceCoverage.has("remix_webp_ocr");
          const senses = merged?.senses ?? [];
          const mergedPronunciation = merged?.pronunciation?.trim() || null;
          const mergedDefinitionsEn =
            merged?.definitionsEn && merged.definitionsEn.length > 0 ? merged.definitionsEn : [definitionEn];
          const mergedDefinitionsZh =
            merged?.definitionsZh && merged.definitionsZh.length > 0 ? merged.definitionsZh : [definitionZh];
          const isKaikkiPrimary = !hasAictionary && !hasRemix;
          const isAictionaryPrimary = hasAictionary;
          const isRemixPrimary = !hasAictionary && hasRemix;

          await tx.dictionaryEntry.upsert({
            where: {
              wordId_source: {
                wordId: saved.id,
                source: "kaikki_open",
              },
            },
            update: {
              headword: word.text,
              partOfSpeech,
              definitionsEn: [definitionEn],
              definitionsZh: [definitionZh],
              senses,
              examples: [],
              sourceUrl: "https://kaikki.org/dictionary/",
              sourceLicense: "CC BY-SA 3.0 and GFDL",
              isPrimary: isKaikkiPrimary,
              lastSyncedAt: new Date(),
            },
            create: {
              id: `de_${saved.id}`,
              wordId: saved.id,
              source: "kaikki_open",
              headword: word.text,
              phoneticIpa: null,
              audioUrl: null,
              partOfSpeech,
              definitionsEn: [definitionEn],
              definitionsZh: [definitionZh],
              senses,
              examples: [],
              sourceUrl: "https://kaikki.org/dictionary/",
              sourceLicense: "CC BY-SA 3.0 and GFDL",
              isPrimary: isKaikkiPrimary,
            },
          });

          if (hasAictionary) {
            await tx.dictionaryEntry.upsert({
              where: {
                wordId_source: {
                  wordId: saved.id,
                  source: "aictionary_open",
                },
              },
              update: {
                headword: word.text,
                phoneticIpa: mergedPronunciation,
                partOfSpeech,
                definitionsEn: mergedDefinitionsEn,
                definitionsZh: mergedDefinitionsZh,
                senses,
                examples: senses.flatMap((sense) => sense.examples),
                sourceUrl: "https://github.com/ahpxex/Aictionary",
                sourceLicense: "See upstream repository license",
                isPrimary: isAictionaryPrimary,
                lastSyncedAt: new Date(),
              },
              create: {
                id: `de_aic_${saved.id}`,
                wordId: saved.id,
                source: "aictionary_open",
                headword: word.text,
                phoneticIpa: mergedPronunciation,
                audioUrl: null,
                partOfSpeech,
                definitionsEn: mergedDefinitionsEn,
                definitionsZh: mergedDefinitionsZh,
                senses,
                examples: senses.flatMap((sense) => sense.examples),
                sourceUrl: "https://github.com/ahpxex/Aictionary",
                sourceLicense: "See upstream repository license",
                isPrimary: isAictionaryPrimary,
              },
            });
          }

          if (hasRemix) {
            await tx.dictionaryEntry.upsert({
              where: {
                wordId_source: {
                  wordId: saved.id,
                  source: "remix_webp_ocr",
                },
              },
              update: {
                headword: word.text,
                partOfSpeech,
                definitionsEn: mergedDefinitionsEn,
                definitionsZh: mergedDefinitionsZh,
                senses,
                examples: [],
                sourceUrl: "https://github.com/SteveSuv/remix-words-funny",
                sourceLicense: "See upstream repository license",
                isPrimary: isRemixPrimary,
                lastSyncedAt: new Date(),
              },
              create: {
                id: `de_rmx_${saved.id}`,
                wordId: saved.id,
                source: "remix_webp_ocr",
                headword: word.text,
                phoneticIpa: null,
                audioUrl: null,
                partOfSpeech,
                definitionsEn: mergedDefinitionsEn,
                definitionsZh: mergedDefinitionsZh,
                senses,
                examples: [],
                sourceUrl: "https://github.com/SteveSuv/remix-words-funny",
                sourceLicense: "See upstream repository license",
                isPrimary: isRemixPrimary,
              },
            });
          }
        }
      },
      { timeout: 120_000 },
    );

    const batchEnd = Math.min(batchStart + BATCH_SIZE, orderedWords.length);
    console.log(`[seed] words batch ${batchStart + 1}-${batchEnd}/${orderedWords.length}`);
  }

  for (const book of manifest) {
    await prisma.wordBookWord.deleteMany({
      where: { wordBookId: book.id },
    });

    const textSet = wordsByBook.get(book.id) ?? new Set<string>();
    const rows = Array.from(textSet)
      .map((text) => {
        const wordId = wordIdByText.get(text);
        if (!wordId) {
          return null;
        }
        return {
          wordBookId: book.id,
          wordId,
        };
      })
      .filter((item): item is { wordBookId: string; wordId: string } => Boolean(item));

    if (rows.length > 0) {
      await prisma.wordBookWord.createMany({
        data: rows,
        skipDuplicates: true,
      });
    }

    console.log(`[seed] linked ${book.id}: ${rows.length} words`);
  }

  console.log(`[seed] completed. total_unique_words=${orderedWords.length}, total_wordbooks=${manifest.length}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
