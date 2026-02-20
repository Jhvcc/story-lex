import Link from "next/link";

import { DEFAULT_WORD_BOOK_ID, SEED_USER_ID } from "@/lib/constants";
import { getTodayReviewList } from "@/lib/domain/learning-service";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const dueWords = await getTodayReviewList(SEED_USER_ID, DEFAULT_WORD_BOOK_ID).catch(() => []);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-600 underline">
          返回首页
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">今日复习</h1>
        <p className="text-zinc-600">按熟练度升序显示到期词汇。</p>
      </header>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <p className="mb-4 text-sm text-zinc-600">到期词数量：{dueWords.length}</p>
        {dueWords.length === 0 ? (
          <p className="text-zinc-500">暂无到期词。</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {dueWords.map((word) => (
              <li key={word.wordId} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                <span className="font-medium">{word.word}</span>
                <span className="text-zinc-500">
                  熟练度 {word.familiarityScore} · 错误 {word.wrongCount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
