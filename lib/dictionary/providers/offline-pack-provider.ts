import { OFFLINE_DICTIONARY_PACK_URL, R2_DICTIONARY_PACK_KEY } from "@/lib/constants";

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

type R2ObjectLike = {
  text(): Promise<string>;
};

type R2BucketLike = {
  get(key: string): Promise<R2ObjectLike | null>;
};

const parsePackPayload = (payload: unknown): Map<string, OfflineEntry> => {
  const map = new Map<string, OfflineEntry>();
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

  return map;
};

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

const loadFromR2 = async (): Promise<Map<string, OfflineEntry> | null> => {
  try {
    const cloudflare = await import("@opennextjs/cloudflare");
    const maybeContext = cloudflare.getCloudflareContext?.();
    const context = maybeContext instanceof Promise ? await maybeContext : maybeContext;
    const env = (context?.env ?? {}) as {
      DICTIONARY_PACK_BUCKET?: R2BucketLike;
    };
    const bucket = env.DICTIONARY_PACK_BUCKET;

    if (!bucket) {
      return null;
    }

    const object = await bucket.get(R2_DICTIONARY_PACK_KEY);
    if (!object) {
      return null;
    }

    const raw = await object.text();
    if (!raw) {
      return null;
    }

    return parsePackPayload(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
};

const loadFromHttpPack = async (): Promise<Map<string, OfflineEntry> | null> => {
  if (!OFFLINE_DICTIONARY_PACK_URL) {
    return null;
  }

  if (!OFFLINE_DICTIONARY_PACK_URL.startsWith("http://") && !OFFLINE_DICTIONARY_PACK_URL.startsWith("https://")) {
    return null;
  }

  const response = await fetch(OFFLINE_DICTIONARY_PACK_URL, {
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
  }).catch(() => null);

  if (!response || !response.ok) {
    return null;
  }

  const payload = (await response.json().catch(() => [])) as unknown;
  return parsePackPayload(payload);
};

const loadPack = async (): Promise<Map<string, OfflineEntry>> => {
  if (cache) {
    return cache;
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = (async () => {
    const r2Pack = await loadFromR2();
    if (r2Pack) {
      cache = r2Pack;
      return r2Pack;
    }

    const httpPack = await loadFromHttpPack();
    if (httpPack) {
      cache = httpPack;
      return httpPack;
    }

    const empty = new Map<string, OfflineEntry>();
    cache = empty;
    return empty;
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
