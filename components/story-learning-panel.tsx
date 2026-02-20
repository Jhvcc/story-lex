"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { DictionaryPanel, type DictionaryWord } from "@/components/dictionary-panel";
import { DictionarySheet } from "@/components/dictionary-sheet";

type DictionaryEntryState = {
  activeWordId: string | null;
  source: "paragraph" | "wordlist";
};

type Paragraph = {
  en: string;
  zh: string;
  highlightedWords: string[];
};

type Props = {
  storyId: string;
  words: Array<{ wordId: string; text: string }>;
  paragraphs: Paragraph[];
};

type DictionaryApiEntry = {
  word: string;
  headword: string;
  phoneticIpa: string | null;
  audioUrl: string | null;
  partOfSpeech: string | null;
  definitionsEn: string[];
  definitionsZh: string[];
  source: "kaikki_open" | "dictionaryapi_free" | "oxford_licensed" | "cambridge_licensed";
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string;
};

const normalizeWord = (value: string): string => {
  return value.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/gi, "");
};

const splitByWhitespace = (value: string): string[] => {
  return value.split(/(\s+)/);
};

export function StoryLearningPanel({ storyId, words, paragraphs }: Props) {
  const t = useTranslations("StoryPanel");

  const [showZh, setShowZh] = useState(true);
  const [submittingLearn, setSubmittingLearn] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [learnMessage, setLearnMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [difficultyScore, setDifficultyScore] = useState(3);
  const [naturalnessScore, setNaturalnessScore] = useState(4);
  const [interestScore, setInterestScore] = useState(4);
  const [comment, setComment] = useState("");
  const [mobileDictionaryOpen, setMobileDictionaryOpen] = useState(false);
  const [dictionaryLoading, setDictionaryLoading] = useState(false);

  const [entryState, setEntryState] = useState<DictionaryEntryState>({
    activeWordId: words[0]?.wordId ?? null,
    source: "wordlist",
  });

  const [dictionaryByWordId, setDictionaryByWordId] = useState<Record<string, DictionaryApiEntry>>({});

  const [wordScores, setWordScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    words.forEach((word) => {
      initial[word.wordId] = 3;
    });
    return initial;
  });

  const wordById = useMemo(() => {
    return new Map(words.map((word) => [word.wordId, word]));
  }, [words]);

  const wordByText = useMemo(() => {
    const map = new Map<string, { wordId: string; text: string }>();
    for (const word of words) {
      const normalized = normalizeWord(word.text);
      if (normalized && !map.has(normalized)) {
        map.set(normalized, word);
      }
    }
    return map;
  }, [words]);

  const activeWord = useMemo(() => {
    if (!entryState.activeWordId) {
      return null;
    }

    const base = wordById.get(entryState.activeWordId);
    if (!base) {
      return null;
    }

    const entry = dictionaryByWordId[entryState.activeWordId];

    const merged: DictionaryWord = {
      wordId: base.wordId,
      text: entry?.headword || base.text,
      phoneticIpa: entry?.phoneticIpa ?? null,
      audioUrl: entry?.audioUrl ?? null,
      partOfSpeech: entry?.partOfSpeech ?? null,
      definitionZh: entry?.definitionsZh?.[0] ?? null,
      definitionEn: entry?.definitionsEn?.[0] ?? null,
      source: entry?.source ?? null,
      sourceUrl: entry?.sourceUrl ?? null,
      sourceLicense: entry?.sourceLicense ?? null,
      sourceUpdatedAt: entry?.sourceUpdatedAt ?? null,
      lastSyncedAt: entry?.lastSyncedAt ?? null,
    };

    return merged;
  }, [entryState.activeWordId, wordById, dictionaryByWordId]);

  useEffect(() => {
    const activeId = entryState.activeWordId;
    if (!activeId || dictionaryByWordId[activeId]) {
      return;
    }

    const base = wordById.get(activeId);
    if (!base) {
      return;
    }

    let cancelled = false;
    setDictionaryLoading(true);

    const loadEntry = async () => {
      try {
        const response = await fetch(`/api/dictionary/entry?word=${encodeURIComponent(base.text)}`);
        const payload = (await response.json()) as { entry?: DictionaryApiEntry };
        if (!response.ok || !payload.entry || cancelled) {
          return;
        }

        setDictionaryByWordId((prev) => ({
          ...prev,
          [activeId]: payload.entry as DictionaryApiEntry,
        }));
      } finally {
        if (!cancelled) {
          setDictionaryLoading(false);
        }
      }
    };

    void loadEntry();

    return () => {
      cancelled = true;
    };
  }, [entryState.activeWordId, dictionaryByWordId, wordById]);

  const mappedScores = useMemo(
    () =>
      words.map((word) => ({
        wordId: word.wordId,
        score: wordScores[word.wordId] ?? 3,
      })),
    [wordScores, words],
  );

  const selectWord = (wordId: string, source: DictionaryEntryState["source"], openMobile = false) => {
    setEntryState({ activeWordId: wordId, source });
    if (
      openMobile &&
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      setMobileDictionaryOpen(true);
    }
  };

  const submitLearning = async () => {
    setSubmittingLearn(true);
    setLearnMessage(null);

    try {
      const response = await fetch("/api/learn/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId,
          wordScores: mappedScores,
          timeSpentSec: 240,
          completed: true,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error?.message ?? t("scores.failed"));
      }

      setLearnMessage(t("scores.success", { count: data.todayReviewList?.length ?? 0 }));
    } catch (error) {
      setLearnMessage(error instanceof Error ? error.message : t("scores.failed"));
    } finally {
      setSubmittingLearn(false);
    }
  };

  const submitFeedback = async () => {
    setSubmittingFeedback(true);
    setFeedbackMessage(null);

    try {
      const response = await fetch("/api/story/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId,
          difficultyScore,
          naturalnessScore,
          interestScore,
          comment,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error || !data.saved) {
        throw new Error(data.error?.message ?? t("feedback.failed"));
      }

      setFeedbackMessage(t("feedback.success"));
    } catch (error) {
      setFeedbackMessage(error instanceof Error ? error.message : t("feedback.failed"));
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-8">
          <section className="space-y-3">
            <button
              type="button"
              onClick={() => setShowZh((value) => !value)}
              className="rounded border border-zinc-300 px-3 py-2 text-sm font-medium"
            >
              {showZh ? t("toggleZhHide") : t("toggleZhShow")}
            </button>

            <div className="space-y-3">
              {paragraphs.map((paragraph, index) => {
                const highlightedSet = new Set(
                  paragraph.highlightedWords
                    .map((word) => normalizeWord(String(word)))
                    .filter((word) => word.length > 0),
                );

                return (
                  <article key={index} className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
                    <p className="text-sm leading-7 text-zinc-900">
                      {splitByWhitespace(paragraph.en).map((token, tokenIndex) => {
                        if (token.trim().length === 0) {
                          return <span key={`${index}-${tokenIndex}`}>{token}</span>;
                        }

                        const normalizedToken = normalizeWord(token);
                        const matchedWord = wordByText.get(normalizedToken);

                        if (!normalizedToken || !highlightedSet.has(normalizedToken) || !matchedWord) {
                          return <span key={`${index}-${tokenIndex}`}>{token}</span>;
                        }

                        const isActive = entryState.activeWordId === matchedWord.wordId;

                        return (
                          <button
                            key={`${index}-${tokenIndex}`}
                            type="button"
                            onClick={() => selectWord(matchedWord.wordId, "paragraph", true)}
                            className={`inline rounded px-0.5 font-medium underline decoration-1 underline-offset-4 ${
                              isActive ? "bg-zinc-900 text-white" : "text-zinc-900 hover:bg-zinc-100"
                            }`}
                          >
                            {token}
                          </button>
                        );
                      })}
                    </p>
                    {showZh ? <p className="mt-2 text-sm leading-7 text-zinc-800">{paragraph.zh}</p> : null}
                  </article>
                );
              })}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-semibold">{t("scores.title")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {words.map((word) => {
                const isActive = entryState.activeWordId === word.wordId;
                return (
                  <div
                    key={word.wordId}
                    className={`space-y-2 rounded border p-3 text-sm ${
                      isActive ? "border-zinc-900 bg-zinc-50" : "border-zinc-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectWord(word.wordId, "wordlist", true)}
                      className="text-left font-medium text-zinc-900 underline decoration-1 underline-offset-4"
                    >
                      {word.text}
                    </button>
                    <select
                      value={wordScores[word.wordId] ?? 3}
                      onChange={(event) =>
                        setWordScores((prev) => ({
                          ...prev,
                          [word.wordId]: Number(event.target.value),
                        }))
                      }
                      className="w-full rounded border border-zinc-300 px-2 py-1"
                    >
                      <option value={5}>{t("scores.remember")}</option>
                      <option value={3}>{t("scores.vague")}</option>
                      <option value={1}>{t("scores.forget")}</option>
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={submitLearning}
                disabled={submittingLearn}
                className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {submittingLearn ? t("scores.submitting") : t("scores.submit")}
              </button>
              {learnMessage ? <p className="text-sm text-zinc-800">{learnMessage}</p> : null}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-semibold">{t("feedback.title")}</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">
                <span className="mb-1 block">{t("feedback.difficulty")}</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={difficultyScore}
                  onChange={(event) => setDifficultyScore(Number(event.target.value))}
                  className="w-full rounded border border-zinc-300 px-2 py-1"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block">{t("feedback.naturalness")}</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={naturalnessScore}
                  onChange={(event) => setNaturalnessScore(Number(event.target.value))}
                  className="w-full rounded border border-zinc-300 px-2 py-1"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block">{t("feedback.interest")}</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={interestScore}
                  onChange={(event) => setInterestScore(Number(event.target.value))}
                  className="w-full rounded border border-zinc-300 px-2 py-1"
                />
              </label>
            </div>

            <label className="mt-3 block text-sm">
              <span className="mb-1 block">{t("feedback.comment")}</span>
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={3}
                className="w-full rounded border border-zinc-300 px-2 py-1"
              />
            </label>

            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={submitFeedback}
                disabled={submittingFeedback}
                className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                {submittingFeedback ? t("feedback.submitting") : t("feedback.submit")}
              </button>
              {feedbackMessage ? <p className="text-sm text-zinc-800">{feedbackMessage}</p> : null}
            </div>
          </section>
        </div>

        <aside className="sticky top-4 hidden self-start lg:block">
          {dictionaryLoading ? <p className="mb-2 text-xs text-zinc-700">{t("dictionary.loading")}</p> : null}
          <DictionaryPanel word={activeWord} />
        </aside>
      </div>

      <DictionarySheet
        open={mobileDictionaryOpen}
        word={activeWord}
        onClose={() => setMobileDictionaryOpen(false)}
      />
    </>
  );
}
