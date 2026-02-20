"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { Link } from "@/i18n/navigation";
import { Tooltip } from "@/components/tooltip";

type GenerateStage = "idle" | "preparing" | "picking" | "generating" | "gating" | "saving" | "done" | "fallback" | "error";

type WordbookOption = {
  id: string;
  name: string;
  description?: string | null;
  wordCount: number;
  isSystem: boolean;
};

type GenerateResponse = {
  degraded: boolean;
  storyId?: string;
  requestId: string;
  paragraphs?: Array<{ en: string; zh: string }>;
  wordList?: Array<{ id: string; text: string }>;
  reason?: string;
  attempts?: number;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  fallback?: {
    todayReviewList: Array<{ wordId: string; word: string; familiarityScore: number }>;
    recentStories: Array<{ storyId: string; preview: string }>;
  };
};

const STAGES: Array<Exclude<GenerateStage, "idle" | "done" | "fallback" | "error">> = [
  "preparing",
  "picking",
  "generating",
  "gating",
  "saving",
];

const strategyOptions = ["weak_first", "random"] as const;
const lengthOptions = ["short", "medium", "long"] as const;
const levelOptions = ["A2", "B1", "B2"] as const;

const getProgressPercent = (stage: GenerateStage): number => {
  if (stage === "idle") return 0;
  if (stage === "done" || stage === "fallback" || stage === "error") return 100;
  const index = STAGES.indexOf(stage);
  if (index < 0) return 10;
  return Math.round(((index + 1) / STAGES.length) * 90);
};

export function GenerateForm() {
  const t = useTranslations("GenerateForm");
  const common = useTranslations("Common");
  const fallbackWordbookId = "wb_oxford_3000";

  const [wordbookId, setWordbookId] = useState(fallbackWordbookId);
  const [n, setN] = useState(10);
  const [level, setLevel] = useState<(typeof levelOptions)[number]>("B1");
  const [strategy, setStrategy] = useState<(typeof strategyOptions)[number]>("weak_first");
  const [length, setLength] = useState<(typeof lengthOptions)[number]>("medium");
  const [loading, setLoading] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [stage, setStage] = useState<GenerateStage>("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [wordbooks, setWordbooks] = useState<WordbookOption[]>([]);
  const [wordbookLoadError, setWordbookLoadError] = useState<string | null>(null);

  const stageTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimers = () => {
    if (stageTimerRef.current) {
      clearInterval(stageTimerRef.current);
      stageTimerRef.current = null;
    }

    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };

  useEffect(() => {
    const loadWordbooks = async () => {
      setWordbookLoadError(null);
      try {
        const response = await fetch("/api/wordbooks");
        const data = (await response.json()) as { wordbooks?: WordbookOption[]; error?: { message?: string } };
        if (!response.ok || data.error) {
          throw new Error(data.error?.message ?? "wordbook load failed");
        }

        const options = data.wordbooks ?? [];
        if (options.length === 0) {
          setWordbooks([
            {
              id: fallbackWordbookId,
              name: t("wordbook.systemFallback"),
              description: "",
              wordCount: 0,
              isSystem: true,
            },
          ]);
          setWordbookId(fallbackWordbookId);
          return;
        }

        setWordbooks(options);
        setWordbookId((prev) =>
          options.some((option) => option.id === prev) ? prev : (options[0]?.id ?? fallbackWordbookId),
        );
      } catch {
        setWordbookLoadError(t("wordbook.loadError"));
        setWordbooks([
          {
            id: fallbackWordbookId,
            name: t("wordbook.systemFallback"),
            description: "",
            wordCount: 0,
            isSystem: true,
          },
        ]);
        setWordbookId(fallbackWordbookId);
      }
    };

    void loadWordbooks();
  }, [t]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, []);

  const selectedWordbook = useMemo(() => {
    return wordbooks.find((option) => option.id === wordbookId) ?? null;
  }, [wordbookId, wordbooks]);

  const canSubmit = useMemo(() => !loading && wordbookId.trim().length > 0, [loading, wordbookId]);

  const translateReason = (reason?: string): string => {
    if (!reason) return common("unknownError");
    switch (reason) {
      case "GENERATION_TIMEOUT":
      case "PROVIDER_UNAVAILABLE":
      case "NO_ENOUGH_CANDIDATES":
      case "QUALITY_GATE_FAIL":
      case "MAX_ATTEMPTS_EXCEEDED":
        return t(`errors.${reason}`);
      default:
        return reason;
    }
  };

  const startProgress = () => {
    clearTimers();
    setStage("preparing");
    setElapsedSec(0);

    elapsedTimerRef.current = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    stageTimerRef.current = setInterval(() => {
      setStage((prev) => {
        const currentIndex = STAGES.indexOf(prev as (typeof STAGES)[number]);
        if (currentIndex < 0) {
          return "preparing";
        }
        const nextIndex = Math.min(currentIndex + 1, STAGES.length - 1);
        return STAGES[nextIndex] as GenerateStage;
      });
    }, 2600);
  };

  const finishProgress = (nextStage: GenerateStage) => {
    clearTimers();
    setStage(nextStage);
  };

  const handleGenerate = async () => {
    if (!canSubmit) return;

    setLoading(true);
    setError(null);
    setResult(null);
    startProgress();

    try {
      const response = await fetch("/api/story/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wordbookId,
          n,
          level,
          strategy,
          length,
        }),
      });

      const data = (await response.json()) as GenerateResponse & { error?: { message: string } };
      if (!response.ok || data.error) {
        throw new Error(data.error?.message ?? common("unknownError"));
      }

      setResult(data);
      finishProgress(data.degraded ? "fallback" : "done");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : common("unknownError"));
      finishProgress("error");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await handleGenerate();
  };

  const progressPercent = getProgressPercent(stage);

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="grid gap-5 rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">{t("title")}</h2>

        <div>
          <label className="mb-1 flex items-center text-sm font-medium">
            {t("fields.wordbook")}
            <Tooltip label={t("fields.wordbook")} content={`${t("tooltips.wordbook")} ${t("tooltips.safe")}`} />
          </label>
          <select
            value={wordbookId}
            onChange={(event) => setWordbookId(event.target.value)}
            className="w-full rounded border border-zinc-300 px-3 py-2"
          >
            {wordbooks.length === 0 ? <option value={fallbackWordbookId}>{t("wordbook.empty")}</option> : null}
            {wordbooks.map((option) => (
              <option key={option.id} value={option.id}>
                {t("wordbook.optionLabel", {
                  name: option.name,
                  count: option.wordCount,
                  description: option.description?.trim() || t("wordbook.noDescription"),
                })}
              </option>
            ))}
          </select>
          {selectedWordbook?.description ? <p className="mt-1 text-xs text-zinc-700">{selectedWordbook.description}</p> : null}
          {wordbookLoadError ? <p className="mt-1 text-xs text-amber-700">{wordbookLoadError}</p> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 flex items-center text-sm font-medium">
              {t("fields.n")}
              <Tooltip label={t("fields.n")} content={`${t("tooltips.n")} ${t("tooltips.safe")}`} />
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={n}
              onChange={(event) => setN(Number(event.target.value))}
              className="w-full rounded border border-zinc-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center text-sm font-medium">
              {t("fields.level")}
              <Tooltip label={t("fields.level")} content={`${t("tooltips.level")} ${t("tooltips.safe")}`} />
            </label>
            <select value={level} onChange={(event) => setLevel(event.target.value as (typeof levelOptions)[number])} className="w-full rounded border border-zinc-300 px-3 py-2">
              {levelOptions.map((option) => (
                <option key={option} value={option}>
                  {t(`options.level.${option}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center text-sm font-medium">
              {t("fields.strategy")}
              <Tooltip label={t("fields.strategy")} content={`${t("tooltips.strategy")} ${t("tooltips.safe")}`} />
            </label>
            <select value={strategy} onChange={(event) => setStrategy(event.target.value as (typeof strategyOptions)[number])} className="w-full rounded border border-zinc-300 px-3 py-2">
              {strategyOptions.map((option) => (
                <option key={option} value={option}>
                  {t(`options.strategy.${option}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center text-sm font-medium">
              {t("fields.length")}
              <Tooltip label={t("fields.length")} content={`${t("tooltips.length")} ${t("tooltips.safe")}`} />
            </label>
            <select value={length} onChange={(event) => setLength(event.target.value as (typeof lengthOptions)[number])} className="w-full rounded border border-zinc-300 px-3 py-2">
              {lengthOptions.map((option) => (
                <option key={option} value={option}>
                  {t(`options.length.${option}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-800">
          <button type="button" className="font-medium underline" onClick={() => setShowAdvanced((prev) => !prev)}>
            {showAdvanced ? t("hideAdvanced") : t("showAdvanced")}
          </button>
          {showAdvanced ? (
            <div className="mt-2">
              <label className="mb-1 block text-sm font-medium text-zinc-700">{t("fields.wordbookRawId")}</label>
              <input
                value={wordbookId}
                onChange={(event) => setWordbookId(event.target.value)}
                className="w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-fit rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? t("actions.submitting") : t("actions.submit")}
        </button>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </form>

      {stage !== "idle" ? (
        <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-5 shadow-sm" aria-live="polite">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">{t("progress.title")}</p>
            <p className="text-xs text-zinc-700">{t("progress.eta")}</p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-zinc-900 transition-all" style={{ width: `${progressPercent}%` }} />
          </div>
          <ul className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
            {STAGES.map((stageItem, index) => {
              const currentIndex = STAGES.indexOf(stage as (typeof STAGES)[number]);
              const isCompleted = stage === "done" || stage === "fallback" || stage === "error" ? true : index < currentIndex;
              const isCurrent = stage === stageItem;
              return (
                <li key={stageItem} className={`rounded border px-2 py-1 ${isCurrent ? "border-zinc-900 bg-zinc-900 text-white" : isCompleted ? "border-zinc-300 bg-zinc-50" : "border-zinc-200 text-zinc-700"}`}>
                  {t(`progress.stages.${stageItem}`)}
                </li>
              );
            })}
          </ul>
          {loading && elapsedSec >= 20 ? <p className="text-xs text-amber-700">{t("progress.slow")}</p> : null}
        </section>
      ) : null}

      {result ? (
        <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
          <header className="space-y-1">
            <p className="text-sm text-zinc-700">{t("result.requestId")}: {result.requestId}</p>
            {result.degraded ? (
              <>
                <p className="text-sm font-medium text-amber-700">{t("result.degraded")}</p>
                <p className="text-sm text-zinc-800">{translateReason(result.reason ?? result.error?.code)}</p>
                {result.error?.message ? <p className="text-xs text-zinc-700">{result.error.message}</p> : null}
                {result.attempts ? <p className="text-xs text-zinc-700">{t("result.attempts", { count: result.attempts })}</p> : null}
              </>
            ) : (
              <p className="text-sm font-medium text-emerald-700">{t("result.success")}</p>
            )}
          </header>

          {result.storyId ? (
            <Link href={`/story/${result.storyId}`} className="inline-block rounded border border-zinc-300 px-3 py-2 text-sm font-medium">
              {t("result.openStory")}
            </Link>
          ) : null}

          {result.degraded ? (
            <button type="button" onClick={() => void handleGenerate()} className="inline-block rounded border border-zinc-300 px-3 py-2 text-sm font-medium">
              {t("actions.retry")}
            </button>
          ) : null}

          {result.fallback ? (
            <div className="space-y-2 text-sm">
              <p className="font-medium">{t("result.fallbackTitle")}</p>
              <p>{t("result.todayReviewCount", { count: result.fallback.todayReviewList.length })}</p>
              <p>{t("result.recentStoriesCount", { count: result.fallback.recentStories.length })}</p>
            </div>
          ) : null}

          {result.paragraphs ? (
            <div className="space-y-3">
              {result.paragraphs.map((paragraph, index) => (
                <article key={index} className="rounded border border-zinc-100 p-3">
                  <p className="mb-2 text-sm leading-7">{paragraph.en}</p>
                  <p className="text-sm leading-7 text-zinc-800">{paragraph.zh}</p>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
