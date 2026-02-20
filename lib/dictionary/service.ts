import { prisma } from "@/lib/db/prisma";
import { AppError, ErrorCode } from "@/lib/errors";
import { createId } from "@/lib/id";
import { dictionaryApiPhoneticProvider } from "@/lib/dictionary/providers/dictionaryapi-phonetic-provider";
import { offlinePackProvider } from "@/lib/dictionary/providers/offline-pack-provider";

type WordRow = {
  id: string;
  text: string;
  partOfSpeech: string | null;
  phoneticIpa: string | null;
  definitionEn: string | null;
  definitionZh: string | null;
};

type DictionaryEntryRow = {
  id: string;
  source: "kaikki_open" | "dictionaryapi_free" | "oxford_licensed" | "cambridge_licensed";
  headword: string;
  phoneticIpa: string | null;
  audioUrl: string | null;
  partOfSpeech: string | null;
  definitionsEn: unknown;
  definitionsZh: unknown;
  examples: unknown;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceUpdatedAt: Date | null;
  lastSyncedAt: Date;
  isPrimary: boolean;
};

export type DictionaryEntryView = {
  word: string;
  headword: string;
  phoneticIpa: string | null;
  audioUrl: string | null;
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  examples: string[];
  source: "kaikki_open" | "dictionaryapi_free" | "oxford_licensed" | "cambridge_licensed";
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string;
};

const SOURCE_PRIORITY: Array<DictionaryEntryView["source"]> = [
  "cambridge_licensed",
  "oxford_licensed",
  "kaikki_open",
  "dictionaryapi_free",
];

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
};

const normalizeWord = (word: string) => word.trim().toLowerCase();

const scoreEntry = (entry: DictionaryEntryRow) => {
  const priority = SOURCE_PRIORITY.indexOf(entry.source);
  const hasIpa = entry.phoneticIpa ? 1 : 0;
  const hasAudio = entry.audioUrl ? 1 : 0;
  const definitionCount = asStringArray(entry.definitionsEn).length + asStringArray(entry.definitionsZh).length;
  return {
    priority: priority < 0 ? 999 : priority,
    richness: hasIpa + hasAudio + Math.min(definitionCount, 5),
  };
};

const pickPrimary = (entries: DictionaryEntryRow[]): DictionaryEntryRow | null => {
  if (entries.length === 0) {
    return null;
  }

  const sorted = [...entries].sort((a, b) => {
    const scoreA = scoreEntry(a);
    const scoreB = scoreEntry(b);
    if (scoreA.priority !== scoreB.priority) {
      return scoreA.priority - scoreB.priority;
    }
    if (scoreA.richness !== scoreB.richness) {
      return scoreB.richness - scoreA.richness;
    }
    return b.lastSyncedAt.getTime() - a.lastSyncedAt.getTime();
  });

  return sorted[0] ?? null;
};

const upsertFallbackOfflineEntry = async (word: WordRow) => {
  const offline = await offlinePackProvider.lookup(word.text);

  const entry = offline
    ? {
        headword: offline.headword,
        phoneticIpa: offline.phoneticIpa ?? word.phoneticIpa,
        audioUrl: offline.audioUrl ?? null,
        partOfSpeech: offline.partOfSpeech ?? word.partOfSpeech,
        definitionsEn: offline.definitionsEn.length > 0 ? offline.definitionsEn : word.definitionEn ? [word.definitionEn] : [],
        definitionsZh: offline.definitionsZh.length > 0 ? offline.definitionsZh : word.definitionZh ? [word.definitionZh] : [],
        examples: offline.examples ?? [],
        sourceUrl: offline.sourceUrl ?? "https://kaikki.org/dictionary/",
        sourceLicense: "CC BY-SA 3.0 and GFDL",
        sourceUpdatedAt: offline.sourceUpdatedAt ?? null,
      }
    : {
        headword: word.text,
        phoneticIpa: word.phoneticIpa,
        audioUrl: null,
        partOfSpeech: word.partOfSpeech,
        definitionsEn: word.definitionEn ? [word.definitionEn] : [],
        definitionsZh: word.definitionZh ? [word.definitionZh] : [],
        examples: [],
        sourceUrl: "https://kaikki.org/dictionary/",
        sourceLicense: "CC BY-SA 3.0 and GFDL",
        sourceUpdatedAt: null,
      };

  await prisma.dictionaryEntry.upsert({
    where: {
      wordId_source: {
        wordId: word.id,
        source: "kaikki_open",
      },
    },
    update: {
      ...entry,
      lastSyncedAt: new Date(),
    },
    create: {
      id: createId("de"),
      wordId: word.id,
      source: "kaikki_open",
      ...entry,
    },
  });
};

const upsertPhoneticSupplement = async (word: WordRow) => {
  const result = await dictionaryApiPhoneticProvider.lookup(word.text);
  if (!result) {
    return;
  }

  await prisma.dictionaryEntry.upsert({
    where: {
      wordId_source: {
        wordId: word.id,
        source: "dictionaryapi_free",
      },
    },
    update: {
      headword: word.text,
      phoneticIpa: result.ipa ?? null,
      audioUrl: result.audioUrl ?? null,
      partOfSpeech: word.partOfSpeech,
      definitionsEn: word.definitionEn ? [word.definitionEn] : [],
      definitionsZh: word.definitionZh ? [word.definitionZh] : [],
      examples: [],
      sourceUrl: result.sourceUrl ?? null,
      sourceLicense: "dictionaryapi.dev free API",
      sourceUpdatedAt: null,
      lastSyncedAt: new Date(),
    },
    create: {
      id: createId("de"),
      wordId: word.id,
      source: "dictionaryapi_free",
      headword: word.text,
      phoneticIpa: result.ipa ?? null,
      audioUrl: result.audioUrl ?? null,
      partOfSpeech: word.partOfSpeech,
      definitionsEn: word.definitionEn ? [word.definitionEn] : [],
      definitionsZh: word.definitionZh ? [word.definitionZh] : [],
      examples: [],
      sourceUrl: result.sourceUrl ?? null,
      sourceLicense: "dictionaryapi.dev free API",
      sourceUpdatedAt: null,
    },
  });

  if (result.ipa) {
    await prisma.dictionaryEntry.updateMany({
      where: {
        wordId: word.id,
        source: "kaikki_open",
        phoneticIpa: null,
      },
      data: {
        phoneticIpa: result.ipa,
      },
    });
  }

  if (result.audioUrl) {
    await prisma.dictionaryEntry.updateMany({
      where: {
        wordId: word.id,
        source: "kaikki_open",
        audioUrl: null,
      },
      data: {
        audioUrl: result.audioUrl,
      },
    });
  }
};

const refreshPrimaryForWord = async (wordId: string) => {
  const entries = (await prisma.dictionaryEntry.findMany({
    where: { wordId },
  })) as unknown as DictionaryEntryRow[];

  const primary = pickPrimary(entries);

  await prisma.dictionaryEntry.updateMany({
    where: { wordId },
    data: { isPrimary: false },
  });

  if (primary) {
    await prisma.dictionaryEntry.update({
      where: { id: primary.id },
      data: { isPrimary: true },
    });
  }
};

const hydrateWordEntry = async (word: WordRow) => {
  await upsertFallbackOfflineEntry(word);

  const primary = await prisma.dictionaryEntry.findFirst({
    where: {
      wordId: word.id,
      isPrimary: true,
    },
  });

  if (!primary || (!primary.phoneticIpa && !primary.audioUrl)) {
    await upsertPhoneticSupplement(word);
  }

  await refreshPrimaryForWord(word.id);
};

const toEntryView = (word: WordRow, entry: DictionaryEntryRow): DictionaryEntryView => {
  return {
    word: word.text,
    headword: entry.headword,
    phoneticIpa: entry.phoneticIpa,
    audioUrl: entry.audioUrl,
    partOfSpeech: entry.partOfSpeech,
    definitionsEn: asStringArray(entry.definitionsEn),
    definitionsZh: asStringArray(entry.definitionsZh),
    examples: asStringArray(entry.examples),
    source: entry.source,
    sourceUrl: entry.sourceUrl,
    sourceLicense: entry.sourceLicense,
    sourceUpdatedAt: entry.sourceUpdatedAt ? entry.sourceUpdatedAt.toISOString() : null,
    lastSyncedAt: entry.lastSyncedAt.toISOString(),
  };
};

const findWordByText = async (wordText: string): Promise<WordRow | null> => {
  return prisma.word.findFirst({
    where: {
      text: {
        equals: normalizeWord(wordText),
        mode: "insensitive",
      },
    },
    select: {
      id: true,
      text: true,
      partOfSpeech: true,
      phoneticIpa: true,
      definitionEn: true,
      definitionZh: true,
    },
  }) as unknown as Promise<WordRow | null>;
};

export const getDictionaryEntryByWord = async (wordText: string): Promise<DictionaryEntryView> => {
  const word = await findWordByText(wordText);
  if (!word) {
    throw new AppError(ErrorCode.DICTIONARY_ENTRY_NOT_FOUND, "Word not found", 404);
  }

  await hydrateWordEntry(word);

  const primary = (await prisma.dictionaryEntry.findFirst({
    where: {
      wordId: word.id,
      isPrimary: true,
    },
  })) as unknown as DictionaryEntryRow | null;

  if (!primary) {
    throw new AppError(ErrorCode.DICTIONARY_ENTRY_NOT_FOUND, "Dictionary entry not found", 404);
  }

  return toEntryView(word, primary);
};

export const searchDictionaryWords = async (query: string, limit = 10) => {
  const normalized = query.trim();
  if (!normalized) {
    return [];
  }

  const words = await prisma.word.findMany({
    where: {
      text: {
        contains: normalizeWord(normalized),
        mode: "insensitive",
      },
    },
    select: {
      id: true,
      text: true,
      dictionaryEntries: {
        where: {
          isPrimary: true,
        },
        take: 1,
      },
    },
    take: Math.min(50, Math.max(1, limit)),
    orderBy: {
      text: "asc",
    },
  });

  return words.map((item) => ({
    wordId: item.id,
    word: item.text,
    hasPrimaryEntry: item.dictionaryEntries.length > 0,
  }));
};

export const syncDictionaryEntries = async (input: { trigger: "manual" | "scheduled" | "on_demand"; limit?: number }) => {
  const startedAt = new Date();
  const run = await prisma.dictionarySyncRun.create({
    data: {
      id: createId("dsr"),
      trigger: input.trigger,
      status: "running",
      startedAt,
    },
  });

  const words = (await prisma.word.findMany({
    select: {
      id: true,
      text: true,
      partOfSpeech: true,
      phoneticIpa: true,
      definitionEn: true,
      definitionZh: true,
    },
    take: input.limit && input.limit > 0 ? input.limit : undefined,
    orderBy: {
      frequencyRank: "asc",
    },
  })) as unknown as WordRow[];

  let updatedCount = 0;
  let failedCount = 0;

  for (const word of words) {
    try {
      await hydrateWordEntry(word);
      updatedCount += 1;
    } catch {
      failedCount += 1;
    }
  }

  const finalStatus = failedCount > 0 ? "failed" : "success";

  await prisma.dictionarySyncRun.update({
    where: { id: run.id },
    data: {
      status: finalStatus,
      totalWords: words.length,
      updatedCount,
      failedCount,
      endedAt: new Date(),
      errorSummary: failedCount > 0 ? `Failed ${failedCount} words` : null,
    },
  });

  return {
    runId: run.id,
    status: finalStatus,
    totalWords: words.length,
    updatedCount,
    failedCount,
  };
};
