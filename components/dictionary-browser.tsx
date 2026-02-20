"use client";

import { FormEvent, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

type SearchItem = {
  wordId: string;
  word: string;
  hasPrimaryEntry: boolean;
};

type DictionaryEntryView = {
  word: string;
  headword: string;
  phoneticIpa: string | null;
  phoneticDisplay: string | null;
  phoneticKind: "ipa" | "approx" | "none";
  phoneticSource:
    | "kaikki_open"
    | "dictionaryapi_free"
    | "aictionary_open"
    | "remix_webp_ocr"
    | "oxford_licensed"
    | "cambridge_licensed"
    | null;
  audioUrl: string | null;
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  senses: Array<{
    partOfSpeech: string | null;
    definitionsEn: string[];
    definitionsZh: string[];
    examples: string[];
  }>;
  examples: string[];
  source:
    | "kaikki_open"
    | "dictionaryapi_free"
    | "aictionary_open"
    | "remix_webp_ocr"
    | "oxford_licensed"
    | "cambridge_licensed";
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string;
};

const sourceKeyMap: Record<DictionaryEntryView["source"], string> = {
  kaikki_open: "source.kaikki_open",
  dictionaryapi_free: "source.dictionaryapi_free",
  aictionary_open: "source.aictionary_open",
  remix_webp_ocr: "source.remix_webp_ocr",
  oxford_licensed: "source.oxford_licensed",
  cambridge_licensed: "source.cambridge_licensed",
};

export function DictionaryBrowser() {
  const t = useTranslations("DictionaryPage");

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [items, setItems] = useState<SearchItem[]>([]);
  const [entry, setEntry] = useState<DictionaryEntryView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sourceLabel = useMemo(() => {
    if (!entry) return "";
    return t(sourceKeyMap[entry.source]);
  }, [entry, t]);

  const phoneticSourceLabel = useMemo(() => {
    if (!entry?.phoneticSource) return "";
    return t(sourceKeyMap[entry.phoneticSource]);
  }, [entry, t]);

  const displayPartOfSpeech = useMemo(() => {
    if (!entry) {
      return null;
    }
    if (entry.partOfSpeech?.trim()) {
      return entry.partOfSpeech.trim();
    }
    return entry.senses.find((sense) => sense.partOfSpeech?.trim())?.partOfSpeech?.trim() ?? null;
  }, [entry]);

  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearching(true);
    setError(null);

    try {
      const response = await fetch(`/api/dictionary/search?q=${encodeURIComponent(query)}&limit=20`);
      const payload = (await response.json()) as { items?: SearchItem[]; error?: { message?: string } };
      if (!response.ok || payload.error) {
        throw new Error(payload.error?.message || t("errors.searchFailed"));
      }
      setItems(payload.items ?? []);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : t("errors.searchFailed"));
    } finally {
      setSearching(false);
    }
  };

  const openEntry = async (word: string) => {
    setError(null);
    try {
      const response = await fetch(`/api/dictionary/entry?word=${encodeURIComponent(word)}`);
      const payload = (await response.json()) as { entry?: DictionaryEntryView; error?: { message?: string } };
      if (!response.ok || payload.error || !payload.entry) {
        throw new Error(payload.error?.message || t("errors.entryFailed"));
      }
      setEntry(payload.entry);
    } catch (entryError) {
      setError(entryError instanceof Error ? entryError.message : t("errors.entryFailed"));
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <form onSubmit={search} className="space-y-3">
          <label className="block text-sm font-medium text-zinc-700">
            {t("searchLabel")}
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="mt-1 w-full rounded border border-zinc-300 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={searching}
            className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {searching ? t("searching") : t("search")}
          </button>
        </form>

        <ul className="space-y-2 text-sm">
          {items.map((item) => (
            <li key={item.wordId}>
              <button
                type="button"
                onClick={() => void openEntry(item.word)}
                className="w-full rounded border border-zinc-200 px-3 py-2 text-left hover:border-zinc-400"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{item.word}</span>
                  <span className="text-xs text-zinc-700">{item.hasPrimaryEntry ? t("hasEntry") : t("noEntry")}</span>
                </div>
              </button>
            </li>
          ))}
          {items.length === 0 ? <li className="text-zinc-700">{t("empty")}</li> : null}
        </ul>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        {!entry ? (
          <p className="text-sm text-zinc-700">{t("entryEmpty")}</p>
        ) : (
          <div className="space-y-4">
            <header className="space-y-1">
              <h2 className="text-3xl font-semibold">{entry.headword}</h2>
              <p className="text-sm text-zinc-800">{entry.phoneticDisplay || entry.phoneticIpa || t("fallbackPhonetic")}</p>
              <p className="text-xs text-zinc-700">
                {entry.phoneticKind === "ipa"
                  ? t("phoneticIpaLabel")
                  : entry.phoneticKind === "approx"
                    ? t("phoneticApproxLabel")
                    : t("phoneticNoneLabel")}
              </p>
              {phoneticSourceLabel ? <p className="text-xs text-zinc-700">{t("phoneticSourceLabel", { source: phoneticSourceLabel })}</p> : null}
              <p className="text-xs text-zinc-700">{displayPartOfSpeech || t("fallbackPartOfSpeech")}</p>
            </header>

            {entry.audioUrl ? (
              <audio controls preload="none" src={entry.audioUrl} className="w-full">
                {t("audioUnsupported")}
              </audio>
            ) : null}

            <div>
              <h3 className="mb-2 text-sm font-semibold">{t("sensesTitle")}</h3>
              <div className="space-y-3">
                {(entry.senses.length > 0
                  ? entry.senses
                  : [
                      {
                        partOfSpeech: entry.partOfSpeech,
                        definitionsZh: entry.definitionsZh,
                        definitionsEn: entry.definitionsEn,
                        examples: [],
                      },
                    ]
                ).map((sense, senseIndex) => (
                  <section key={`sense-${senseIndex}`} className="rounded border border-zinc-100 bg-zinc-50 p-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-700">
                      {t("partOfSpeechGroup", { pos: sense.partOfSpeech || t("fallbackPartOfSpeech") })}
                    </p>
                    <div>
                      <h4 className="mb-1 text-sm font-semibold">{t("definitionZh")}</h4>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700">
                        {(sense.definitionsZh.length > 0 ? sense.definitionsZh : [t("fallbackDefinitionZh")]).map(
                          (item, index) => (
                            <li key={`sense-zh-${senseIndex}-${index}`}>{item}</li>
                          ),
                        )}
                      </ul>
                    </div>
                    <div className="mt-2">
                      <h4 className="mb-1 text-sm font-semibold">{t("definitionEn")}</h4>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700">
                        {(sense.definitionsEn.length > 0 ? sense.definitionsEn : [t("fallbackDefinitionEn")]).map(
                          (item, index) => (
                            <li key={`sense-en-${senseIndex}-${index}`}>{item}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  </section>
                ))}
              </div>
            </div>

            <div className="rounded border border-zinc-100 bg-zinc-50 p-3 text-xs text-zinc-800">
              <p>{t("sourceLabel", { source: sourceLabel })}</p>
              <p>{t("updatedLabel", { time: new Date(entry.lastSyncedAt).toLocaleString() })}</p>
              {entry.sourceUpdatedAt ? (
                <p>{t("sourceUpdatedLabel", { time: new Date(entry.sourceUpdatedAt).toLocaleString() })}</p>
              ) : null}
              {entry.sourceLicense ? <p>{t("licenseLabel", { license: entry.sourceLicense })}</p> : null}
              {entry.sourceUrl ? (
                <a className="underline" href={entry.sourceUrl} target="_blank" rel="noreferrer">
                  {t("sourceLink")}
                </a>
              ) : null}
            </div>
          </div>
        )}

        {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      </section>
    </div>
  );
}
