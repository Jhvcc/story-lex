export type OfflineEntry = {
  headword: string;
  phoneticIpa?: string | null;
  audioUrl?: string | null;
  partOfSpeech?: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  examples?: string[];
  sourceUrl?: string | null;
  sourceUpdatedAt?: Date | null;
};

export type PhoneticLookup = {
  ipa?: string | null;
  audioUrl?: string | null;
  sourceUrl?: string | null;
};

export type OfflineDictionaryProvider = {
  name: string;
  lookup: (word: string) => Promise<OfflineEntry | null>;
};

export type PhoneticProvider = {
  name: string;
  lookup: (word: string) => Promise<PhoneticLookup | null>;
};

export type CommercialDictionaryProvider = {
  name: string;
  lookup: (word: string, licenseConfig: Record<string, string>) => Promise<OfflineEntry | null>;
};
