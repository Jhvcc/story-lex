import Link from "next/link";

import { DEFAULT_WORD_BOOK_ID, SEED_USER_ID } from "@/lib/constants";
import { getTodayReviewList } from "@/lib/domain/learning-service";
import { getRecentStories } from "@/lib/domain/story-query-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [dueWords, recentStories] = await Promise.all([
    getTodayReviewList(SEED_USER_ID, DEFAULT_WORD_BOOK_ID).catch(() => []),
    getRecentStories(5).catch(() => []),
  ]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-6 py-12">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">StoryLex</h1>
        <p className="max-w-2xl text-zinc-600">
          情境化词汇学习系统：抽词、生成故事、学习提交、SRS 复习与反馈闭环。
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/generate"
          className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400"
        >
          <h2 className="mb-2 text-lg font-semibold">生成故事</h2>
          <p className="text-zinc-600">选择词书和策略，触发完整 Gate 链路。</p>
        </Link>
        <Link
          href="/review"
          className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400"
        >
          <h2 className="mb-2 text-lg font-semibold">今日复习</h2>
          <p className="text-zinc-600">查看到期词汇并按熟练度排序。</p>
        </Link>
        <Link
          href="/progress"
          className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400"
        >
          <h2 className="mb-2 text-lg font-semibold">学习进度</h2>
          <p className="text-zinc-600">熟练度分布与高错词统计。</p>
        </Link>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-5 text-sm shadow-sm">
          <h2 className="mb-2 text-lg font-semibold">今日到期</h2>
          <p className="text-3xl font-bold">{dueWords.length}</p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-semibold">到期词预览</h3>
          {dueWords.length === 0 ? (
            <p className="text-zinc-500">暂无到期词。</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {dueWords.slice(0, 10).map((item) => (
                <li key={item.wordId} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                  <span className="font-medium">{item.word}</span>
                  <span className="text-zinc-500">熟练度 {item.familiarityScore}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-semibold">最近故事</h3>
          {recentStories.length === 0 ? (
            <p className="text-zinc-500">还没有生成故事。</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {recentStories.map((story) => (
                <li key={story.id} className="rounded border border-zinc-100 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium">{story.id}</span>
                    <span className="text-zinc-500">{new Date(story.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-zinc-600">{story.paragraphs[0]?.en ?? ""}</p>
                  <Link href={`/story/${story.id}`} className="mt-2 inline-block text-sm font-medium text-zinc-900 underline">
                    继续学习
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
