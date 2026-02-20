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
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label={t("dictionary.close")}
        onClick={onClose}
        className="absolute inset-0 bg-zinc-900/40"
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-2xl bg-zinc-50 p-4">
        <DictionaryPanel word={word} showClose onClose={onClose} />
      </div>
    </div>
  );
}
