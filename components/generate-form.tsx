"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type GenerateResponse = {
  degraded: boolean;
  storyId?: string;
  requestId: string;
  paragraphs?: Array<{ en: string; zh: string }>;
  wordList?: Array<{ id: string; text: string }>;
  reason?: string;
  fallback?: {
    todayReviewList: Array<{ wordId: string; word: string; familiarityScore: number }>;
    recentStories: Array<{ storyId: string; preview: string }>;
  };
};

export function GenerateForm() {
  const [wordbookId, setWordbookId] = useState("wb_001");
  const [n, setN] = useState(10);
  const [level, setLevel] = useState("B1");
  const [strategy, setStrategy] = useState("weak_first");
  const [length, setLength] = useState("medium");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => !loading && wordbookId.trim().length > 0, [loading, wordbookId]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setError(null);
    setResult(null);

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
        throw new Error(data.error?.message ?? "生成失败");
      }

      setResult(data);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "生成失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="grid gap-4 rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
        <div>
          <label className="mb-1 block text-sm font-medium">词书 ID</label>
          <input
            value={wordbookId}
            onChange={(event) => setWordbookId(event.target.value)}
            className="w-full rounded border border-zinc-300 px-3 py-2"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-sm font-medium">抽词数量</label>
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
            <label className="mb-1 block text-sm font-medium">难度</label>
            <select value={level} onChange={(event) => setLevel(event.target.value)} className="w-full rounded border border-zinc-300 px-3 py-2">
              <option value="A2">A2</option>
              <option value="B1">B1</option>
              <option value="B2">B2</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">策略</label>
            <select value={strategy} onChange={(event) => setStrategy(event.target.value)} className="w-full rounded border border-zinc-300 px-3 py-2">
              <option value="weak_first">weak_first</option>
              <option value="random">random</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">长度</label>
            <select value={length} onChange={(event) => setLength(event.target.value)} className="w-full rounded border border-zinc-300 px-3 py-2">
              <option value="short">short</option>
              <option value="medium">medium</option>
              <option value="long">long</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-fit rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? "生成中..." : "生成故事"}
        </button>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </form>

      {result ? (
        <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
          <header className="space-y-1">
            <p className="text-sm text-zinc-500">requestId: {result.requestId}</p>
            {result.degraded ? (
              <p className="text-sm font-medium text-amber-700">已降级返回：{result.reason}</p>
            ) : (
              <p className="text-sm font-medium text-emerald-700">生成成功</p>
            )}
          </header>

          {result.storyId ? (
            <Link href={`/story/${result.storyId}`} className="inline-block rounded border border-zinc-300 px-3 py-2 text-sm font-medium">
              打开学习页
            </Link>
          ) : null}

          {result.fallback ? (
            <div className="space-y-3 text-sm">
              <p className="font-medium">降级内容</p>
              <p>今日复习词：{result.fallback.todayReviewList.length}</p>
              <p>最近故事：{result.fallback.recentStories.length}</p>
            </div>
          ) : null}

          {result.paragraphs ? (
            <div className="space-y-3">
              {result.paragraphs.map((paragraph, index) => (
                <article key={index} className="rounded border border-zinc-100 p-3">
                  <p className="mb-2 text-sm leading-7">{paragraph.en}</p>
                  <p className="text-sm leading-7 text-zinc-600">{paragraph.zh}</p>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
