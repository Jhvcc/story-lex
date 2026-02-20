"use client";

import { useTranslations } from "next-intl";

import { DictionaryPanel, type DictionaryWord } from "@/components/dictionary-panel";

type Props = {
  open: boolean;
  word: DictionaryWord | null;
  onClose: () => void;
};

export function DictionarySheet({ open, word, onClose }: Props) {
  const t = useTranslations("StoryPanel");

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-40 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t("dictionary.title")}
    >
      <button
        type="button"
        aria-label={t("dictionary.close")}
        onClick={onClose}
        className="absolute inset-0 bg-zinc-900/40"
      />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[82vh] flex-col rounded-t-2xl bg-zinc-50">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <p className="text-sm font-semibold text-zinc-900">{t("dictionary.title")}</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700"
          >
            {t("dictionary.close")}
          </button>
        </div>
        <div className="overflow-y-auto p-4">
          <DictionaryPanel word={word} />
        </div>
      </div>
    </div>
  );
}
