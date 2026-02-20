"use client";

import { useTranslations } from "next-intl";

export type DictionaryWord = {
  wordId: string;
  text: string;
  phoneticIpa?: string | null;
  phoneticDisplay?: string | null;
  phoneticKind?: "ipa" | "approx" | "none";
  phoneticSource?:
    | "kaikki_open"
    | "dictionaryapi_free"
    | "aictionary_open"
    | "remix_webp_ocr"
    | "oxford_licensed"
    | "cambridge_licensed"
    | null;
  partOfSpeech?: string | null;
  definitionsEn?: string[];
  definitionsZh?: string[];
  audioUrl?: string | null;
  senses?: Array<{
    partOfSpeech: string | null;
    definitionsEn: string[];
    definitionsZh: string[];
    examples: string[];
  }>;
  source?:
    | "kaikki_open"
    | "dictionaryapi_free"
    | "aictionary_open"
    | "remix_webp_ocr"
    | "oxford_licensed"
    | "cambridge_licensed"
    | null;
  sourceUrl?: string | null;
  sourceLicense?: string | null;
  sourceUpdatedAt?: string | null;
  lastSyncedAt?: string | null;
};

type Props = {
  word: DictionaryWord | null;
  showClose?: boolean;
  onClose?: () => void;
};

export function DictionaryPanel({ word, showClose = false, onClose }: Props) {
  const t = useTranslations("StoryPanel");
  const sourceLabel = word?.source ? t(`dictionary.source.${word.source}`) : null;
  const phoneticSourceLabel = word?.phoneticSource ? t(`dictionary.source.${word.phoneticSource}`) : null;
  const zhDefinitions =
    word?.definitionsZh && word.definitionsZh.length > 0 ? word.definitionsZh : [t("dictionary.fallbackDefinitionZh")];
  const enDefinitions =
    word?.definitionsEn && word.definitionsEn.length > 0 ? word.definitionsEn : [t("dictionary.fallbackDefinitionEn")];
  const phoneticKind = word?.phoneticKind ?? (word?.phoneticDisplay || word?.phoneticIpa ? "approx" : "none");
  const phoneticValue = word?.phoneticDisplay?.trim() || word?.phoneticIpa?.trim() || null;
  const phoneticLabel =
    phoneticKind === "ipa"
      ? t("dictionary.phoneticIpaLabel")
      : phoneticKind === "approx"
        ? t("dictionary.phoneticApproxLabel")
        : t("dictionary.phoneticNoneLabel");
  const senses =
    word?.senses && word.senses.length > 0
      ? word.senses
      : [
          {
            partOfSpeech: word?.partOfSpeech ?? null,
            definitionsZh: zhDefinitions,
            definitionsEn: enDefinitions,
            examples: [],
          },
        ];
  const displayPartOfSpeech =
    word?.partOfSpeech?.trim() || senses.find((sense) => sense.partOfSpeech?.trim())?.partOfSpeech?.trim() || null;

  if (!word) {
    return (
      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-zinc-900">{t("dictionary.title")}</h2>
        <p className="text-sm text-zinc-700">{t("dictionary.empty")}</p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-700">{t("dictionary.title")}</p>
          <h2 className="text-2xl font-semibold text-zinc-900">{word.text}</h2>
        </div>
        {showClose && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700"
          >
            {t("dictionary.close")}
          </button>
        ) : null}
      </header>

      <div className="space-y-3 text-sm">
        <div>
          <p className="mb-1 text-xs font-medium text-zinc-700">{t("dictionary.phonetic")}</p>
          <p className="font-medium text-zinc-900">{phoneticValue || t("dictionary.fallbackPhonetic")}</p>
          <p className="mt-1 text-xs text-zinc-700">{phoneticLabel}</p>
          {phoneticSourceLabel ? (
            <p className="mt-0.5 text-xs text-zinc-700">{t("dictionary.phoneticSourceLabel", { source: phoneticSourceLabel })}</p>
          ) : null}
        </div>

        {word.audioUrl ? (
          <audio controls preload="none" src={word.audioUrl} className="w-full">
            {t("dictionary.audioUnsupported")}
          </audio>
        ) : null}

        <div>
          <p className="mb-1 text-xs font-medium text-zinc-700">{t("dictionary.partOfSpeech")}</p>
          <p className="text-zinc-800">{displayPartOfSpeech || t("dictionary.fallbackPartOfSpeech")}</p>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-zinc-700">{t("dictionary.sensesTitle")}</p>
          <div className="space-y-3">
            {senses.map((sense, senseIndex) => (
              <section key={`${word.wordId}-sense-${senseIndex}`} className="rounded border border-zinc-100 bg-zinc-50 p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-700">
                  {t("dictionary.partOfSpeechGroup", {
                    pos: sense.partOfSpeech?.trim() || t("dictionary.fallbackPartOfSpeech"),
                  })}
                </p>
                <div>
                  <p className="mb-1 text-xs font-medium text-zinc-700">{t("dictionary.definitionZh")}</p>
                  <ul className="list-disc space-y-1 pl-5 text-zinc-800">
                    {(sense.definitionsZh.length > 0 ? sense.definitionsZh : [t("dictionary.fallbackDefinitionZh")]).map(
                      (item, index) => (
                        <li key={`zh-${word.wordId}-${senseIndex}-${index}`}>{item}</li>
                      ),
                    )}
                  </ul>
                </div>
                <div className="mt-2">
                  <p className="mb-1 text-xs font-medium text-zinc-700">{t("dictionary.definitionEn")}</p>
                  <ul className="list-disc space-y-1 pl-5 text-zinc-800">
                    {(sense.definitionsEn.length > 0 ? sense.definitionsEn : [t("dictionary.fallbackDefinitionEn")]).map(
                      (item, index) => (
                        <li key={`en-${word.wordId}-${senseIndex}-${index}`}>{item}</li>
                      ),
                    )}
                  </ul>
                </div>
              </section>
            ))}
          </div>
        </div>

        {sourceLabel ? (
          <div className="rounded border border-zinc-100 bg-zinc-50 p-2 text-xs text-zinc-800">
            <p>{t("dictionary.sourceLabel", { source: sourceLabel })}</p>
            {word.lastSyncedAt ? <p>{t("dictionary.updatedAt", { time: new Date(word.lastSyncedAt).toLocaleString() })}</p> : null}
            {word.sourceUpdatedAt ? (
              <p>{t("dictionary.sourceUpdatedAt", { time: new Date(word.sourceUpdatedAt).toLocaleString() })}</p>
            ) : null}
            {word.sourceLicense ? <p>{t("dictionary.license", { license: word.sourceLicense })}</p> : null}
            {word.sourceUrl ? (
              <a href={word.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                {t("dictionary.sourceLink")}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
