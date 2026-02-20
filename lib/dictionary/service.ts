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

type DictionarySourceName =
  | "kaikki_open"
  | "dictionaryapi_free"
  | "aictionary_open"
  | "remix_webp_ocr"
  | "oxford_licensed"
  | "cambridge_licensed";

type DictionarySenseView = {
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  examples: string[];
};

type DictionaryEntryRow = {
  id: string;
  source: DictionarySourceName;
  headword: string;
  phoneticIpa: string | null;
  audioUrl: string | null;
  partOfSpeech: string | null;
  definitionsEn: unknown;
  definitionsZh: unknown;
  senses: unknown;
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
  phoneticDisplay: string | null;
  phoneticKind: "ipa" | "approx" | "none";
  phoneticSource: DictionarySourceName | null;
  audioUrl: string | null;
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  senses: DictionarySenseView[];
  examples: string[];
  source: DictionarySourceName;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string;
};

const LEXICAL_SOURCE_PRIORITY: DictionarySourceName[] = [
  "cambridge_licensed",
  "oxford_licensed",
  "aictionary_open",
  "remix_webp_ocr",
  "kaikki_open",
  "dictionaryapi_free",
];

const PHONETIC_SOURCE_PRIORITY: DictionarySourceName[] = [
  "dictionaryapi_free",
  "cambridge_licensed",
  "oxford_licensed",
  "aictionary_open",
  "remix_webp_ocr",
  "kaikki_open",
];

const AUDIO_SOURCE_PRIORITY: DictionarySourceName[] = [
  "dictionaryapi_free",
  "cambridge_licensed",
  "oxford_licensed",
  "aictionary_open",
  "remix_webp_ocr",
  "kaikki_open",
];

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
};

const asSenseArray = (value: unknown): DictionarySenseView[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const senses: DictionarySenseView[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const raw = item as Record<string, unknown>;
    const partOfSpeech =
      typeof raw.partOfSpeech === "string" && raw.partOfSpeech.trim().length > 0 ? raw.partOfSpeech.trim() : null;
    senses.push({
      partOfSpeech,
      definitionsEn: asStringArray(raw.definitionsEn),
      definitionsZh: asStringArray(raw.definitionsZh),
      examples: asStringArray(raw.examples),
    });
  }

  return senses.filter((sense) => sense.definitionsEn.length > 0 || sense.definitionsZh.length > 0);
};

const normalizeWord = (word: string) => word.trim().toLowerCase();

const scoreLexicalEntry = (entry: DictionaryEntryRow) => {
  const priority = LEXICAL_SOURCE_PRIORITY.indexOf(entry.source);
  const definitionCount = asStringArray(entry.definitionsEn).length + asStringArray(entry.definitionsZh).length;
  const senses = asSenseArray(entry.senses);
  const senseDefinitionCount = senses.reduce(
    (acc, sense) => acc + sense.definitionsEn.length + sense.definitionsZh.length,
    0,
  );
  const senseGroupCount = senses.length;
  return {
    priority: priority < 0 ? 999 : priority,
    richness:
      Math.min(definitionCount, 5) +
      Math.min(senseDefinitionCount, 8) +
      Math.min(senseGroupCount, 3),
  };
};

const pickPrimary = (entries: DictionaryEntryRow[]): DictionaryEntryRow | null => {
  if (entries.length === 0) {
    return null;
  }

  const sorted = [...entries].sort((a, b) => {
    const scoreA = scoreLexicalEntry(a);
    const scoreB = scoreLexicalEntry(b);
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

const chooseBySource = (
  entries: DictionaryEntryRow[],
  sources: DictionarySourceName[],
  predicate: (entry: DictionaryEntryRow) => boolean,
): DictionaryEntryRow | null => {
  for (const source of sources) {
    const found = entries.find((entry) => entry.source === source && predicate(entry));
    if (found) {
      return found;
    }
  }
  return entries.find(predicate) ?? null;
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

  const phoneticEntry = await prisma.dictionaryEntry.findFirst({
    where: {
      wordId: word.id,
      source: "dictionaryapi_free",
    },
  });

  if (!phoneticEntry || (!phoneticEntry.phoneticIpa && !phoneticEntry.audioUrl)) {
    await upsertPhoneticSupplement(word);
  }

  await refreshPrimaryForWord(word.id);
};

const toEntryView = (word: WordRow, entries: DictionaryEntryRow[]): DictionaryEntryView => {
  const lexicalEntry =
    chooseBySource(entries, LEXICAL_SOURCE_PRIORITY, (entry) => {
      const hasDefinitions = asStringArray(entry.definitionsEn).length > 0 || asStringArray(entry.definitionsZh).length > 0;
      return hasDefinitions || asSenseArray(entry.senses).length > 0;
    }) ?? entries[0];

  if (!lexicalEntry) {
    throw new AppError(ErrorCode.DICTIONARY_ENTRY_NOT_FOUND, "Dictionary entry not found", 404);
  }

  const phoneticEntry = chooseBySource(entries, PHONETIC_SOURCE_PRIORITY, (entry) => Boolean(entry.phoneticIpa?.trim()));
  const audioEntry = chooseBySource(entries, AUDIO_SOURCE_PRIORITY, (entry) => Boolean(entry.audioUrl?.trim()));

  const senses = asSenseArray(lexicalEntry.senses);
  const lexicalDefinitionsEn = asStringArray(lexicalEntry.definitionsEn);
  const lexicalDefinitionsZh = asStringArray(lexicalEntry.definitionsZh);
  const normalizedDefinitionsEn = lexicalDefinitionsEn.length > 0 ? lexicalDefinitionsEn : word.definitionEn ? [word.definitionEn] : [];
  const normalizedDefinitionsZh = lexicalDefinitionsZh.length > 0 ? lexicalDefinitionsZh : word.definitionZh ? [word.definitionZh] : [];
  const fallbackSense: DictionarySenseView[] =
    senses.length > 0
      ? senses
      : [
          {
            partOfSpeech: lexicalEntry.partOfSpeech,
            definitionsEn: normalizedDefinitionsEn,
            definitionsZh: normalizedDefinitionsZh,
            examples: asStringArray(lexicalEntry.examples),
          },
        ].filter((sense) => sense.definitionsEn.length > 0 || sense.definitionsZh.length > 0);

  const phoneticDisplay = phoneticEntry?.phoneticIpa?.trim() || null;
  const phoneticKind: "ipa" | "approx" | "none" = !phoneticDisplay
    ? "none"
    : phoneticEntry?.source === "dictionaryapi_free"
      ? "ipa"
      : "approx";
  const phoneticSource = phoneticDisplay ? phoneticEntry?.source ?? null : null;

  return {
    word: word.text,
    headword: lexicalEntry.headword || word.text,
    phoneticIpa: phoneticDisplay,
    phoneticDisplay,
    phoneticKind,
    phoneticSource,
    audioUrl: audioEntry?.audioUrl ?? null,
    partOfSpeech: lexicalEntry.partOfSpeech,
    definitionsEn: normalizedDefinitionsEn,
    definitionsZh: normalizedDefinitionsZh,
    senses: fallbackSense,
    examples: asStringArray(lexicalEntry.examples),
    source: lexicalEntry.source,
    sourceUrl: lexicalEntry.sourceUrl,
    sourceLicense: lexicalEntry.sourceLicense,
    sourceUpdatedAt: lexicalEntry.sourceUpdatedAt ? lexicalEntry.sourceUpdatedAt.toISOString() : null,
    lastSyncedAt: lexicalEntry.lastSyncedAt.toISOString(),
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

  const entries = (await prisma.dictionaryEntry.findMany({
    where: {
      wordId: word.id,
    },
  })) as unknown as DictionaryEntryRow[];

  if (entries.length === 0) {
    throw new AppError(ErrorCode.DICTIONARY_ENTRY_NOT_FOUND, "Dictionary entry not found", 404);
  }

  return toEntryView(word, entries);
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
