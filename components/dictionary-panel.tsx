"use client";

import { useTranslations } from "next-intl";

export type DictionaryWord = {
  wordId: string;
  text: string;
  phoneticIpa?: string | null;
  partOfSpeech?: string | null;
  definitionEn?: string | null;
  definitionZh?: string | null;
};

type Props = {
  word: DictionaryWord | null;
  showClose?: boolean;
  onClose?: () => void;
};

export function DictionaryPanel({ word, showClose = false, onClose }: Props) {
  const t = useTranslations("StoryPanel");

  if (!word) {
    return (
      <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold text-zinc-900">{t("dictionary.title")}</h2>
        <p className="text-sm text-zinc-500">{t("dictionary.empty")}</p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{t("dictionary.title")}</p>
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
          <p className="mb-1 text-xs font-medium text-zinc-500">{t("dictionary.phonetic")}</p>
          <p className="font-medium text-zinc-900">{word.phoneticIpa?.trim() || t("dictionary.fallbackPhonetic")}</p>
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-zinc-500">{t("dictionary.partOfSpeech")}</p>
          <p className="text-zinc-800">{word.partOfSpeech?.trim() || t("dictionary.fallbackPartOfSpeech")}</p>
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-zinc-500">{t("dictionary.definitionZh")}</p>
          <p className="text-zinc-800">{word.definitionZh?.trim() || t("dictionary.fallbackDefinitionZh")}</p>
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-zinc-500">{t("dictionary.definitionEn")}</p>
          <p className="text-zinc-800">{word.definitionEn?.trim() || t("dictionary.fallbackDefinitionEn")}</p>
        </div>
      </div>
    </section>
  );
}
