import { OFFLINE_DICTIONARY_PACK_URL } from "@/lib/constants";
import { readFile } from "fs/promises";

import type { OfflineDictionaryProvider, OfflineEntry } from "@/lib/dictionary/providers/types";

type RawOfflineRecord = {
  word?: string;
  headword?: string;
  phoneticIpa?: string;
  audioUrl?: string;
  partOfSpeech?: string;
  definitionsEn?: string[];
  definitionsZh?: string[];
  examples?: string[];
  sourceUrl?: string;
  sourceUpdatedAt?: string;
};

let cache: Map<string, OfflineEntry> | null = null;
let loadingPromise: Promise<Map<string, OfflineEntry>> | null = null;

const normalize = (word: string) => word.trim().toLowerCase();

const toEntry = (record: RawOfflineRecord): OfflineEntry | null => {
  const headword = (record.headword ?? record.word ?? "").trim();
  if (!headword) {
    return null;
  }

  return {
    headword,
    phoneticIpa: record.phoneticIpa ?? null,
    audioUrl: record.audioUrl ?? null,
    partOfSpeech: record.partOfSpeech ?? null,
    definitionsEn: Array.isArray(record.definitionsEn) ? record.definitionsEn : [],
    definitionsZh: Array.isArray(record.definitionsZh) ? record.definitionsZh : [],
    examples: Array.isArray(record.examples) ? record.examples : [],
    sourceUrl: record.sourceUrl ?? null,
    sourceUpdatedAt: record.sourceUpdatedAt ? new Date(record.sourceUpdatedAt) : null,
  };
};

const loadPack = async (): Promise<Map<string, OfflineEntry>> => {
  if (cache) {
    return cache;
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = (async () => {
    const map = new Map<string, OfflineEntry>();

    if (!OFFLINE_DICTIONARY_PACK_URL) {
      cache = map;
      return map;
    }

    let payload: unknown = [];

    if (OFFLINE_DICTIONARY_PACK_URL.startsWith("http://") || OFFLINE_DICTIONARY_PACK_URL.startsWith("https://")) {
      const response = await fetch(OFFLINE_DICTIONARY_PACK_URL, {
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      }).catch(() => null);

      if (!response || !response.ok) {
        cache = map;
        return map;
      }

      payload = (await response.json().catch(() => [])) as unknown;
    } else {
      const fileRaw = await readFile(OFFLINE_DICTIONARY_PACK_URL, "utf8").catch(() => "");
      if (!fileRaw) {
        cache = map;
        return map;
      }
      try {
        payload = JSON.parse(fileRaw) as unknown;
      } catch {
        cache = map;
        return map;
      }
    }

    const records = Array.isArray(payload) ? payload : [];

    for (const raw of records) {
      if (!raw || typeof raw !== "object") {
        continue;
      }
      const entry = toEntry(raw as RawOfflineRecord);
      if (!entry) {
        continue;
      }
      map.set(normalize(entry.headword), entry);
    }

    cache = map;
    return map;
  })();

  return loadingPromise;
};

export const offlinePackProvider: OfflineDictionaryProvider = {
  name: "kaikki_open",
  async lookup(word: string) {
    const pack = await loadPack();
    return pack.get(normalize(word)) ?? null;
  },
};
