import { DICTIONARYAPI_BASE_URL } from "@/lib/constants";

import type { PhoneticLookup, PhoneticProvider } from "@/lib/dictionary/providers/types";

type DictionaryApiPhonetic = {
  text?: string;
  audio?: string;
};

type DictionaryApiEntry = {
  phonetic?: string;
  phonetics?: DictionaryApiPhonetic[];
};

const pickFirst = (values: Array<string | undefined | null>): string | null => {
  for (const value of values) {
    if (value && value.trim()) {
      return value.trim();
    }
  }
  return null;
};

export const dictionaryApiPhoneticProvider: PhoneticProvider = {
  name: "dictionaryapi_free",
  async lookup(word: string): Promise<PhoneticLookup | null> {
    const normalized = word.trim().toLowerCase();
    if (!normalized) {
      return null;
    }

    const response = await fetch(`${DICTIONARYAPI_BASE_URL}/${encodeURIComponent(normalized)}`, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    }).catch(() => null);

    if (!response || !response.ok) {
      return null;
    }

    const payload = (await response.json().catch(() => [])) as unknown;
    if (!Array.isArray(payload) || payload.length === 0) {
      return null;
    }

    const first = payload[0] as DictionaryApiEntry;
    const phonetics = Array.isArray(first.phonetics) ? first.phonetics : [];

    const ipa = pickFirst([first.phonetic, ...phonetics.map((item) => item.text)]);
    const audioUrl = pickFirst(phonetics.map((item) => item.audio));

    if (!ipa && !audioUrl) {
      return null;
    }

    return {
      ipa,
      audioUrl,
      sourceUrl: `${DICTIONARYAPI_BASE_URL}/${encodeURIComponent(normalized)}`,
    };
  },
};
