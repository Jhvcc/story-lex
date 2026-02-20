import Link from "next/link";

import { SEED_USER_ID } from "@/lib/constants";
import { getProgressSummary } from "@/lib/domain/learning-service";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const summary = await getProgressSummary(SEED_USER_ID).catch(() => ({
    totalTrackedWords: 0,
    familiarityDistribution: Array.from({ length: 6 }, (_, score) => ({ score, count: 0 })),
    topWrongWords: [] as Array<{ wordId: string; word: string; wrongCount: number; familiarityScore: number }>,
  }));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-600 underline">
          返回首页
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">学习进度</h1>
        <p className="text-zinc-600">熟练度分布与错词统计。</p>
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">熟练度分布</h2>
          <p className="mb-3 text-sm text-zinc-600">总跟踪词汇：{summary.totalTrackedWords}</p>
          <ul className="space-y-2 text-sm">
            {summary.familiarityDistribution.map((item) => (
              <li key={item.score} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                <span>score {item.score}</span>
                <span className="font-medium">{item.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">高错词 Top 20</h2>
          {summary.topWrongWords.length === 0 ? (
            <p className="text-sm text-zinc-500">暂无数据。</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {summary.topWrongWords.map((item) => (
                <li key={item.wordId} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                  <span className="font-medium">{item.word}</span>
                  <span className="text-zinc-500">错误 {item.wrongCount}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
