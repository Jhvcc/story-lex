import { getLocale, getTranslations } from "next-intl/server";

import { DEFAULT_WORD_BOOK_ID } from "@/lib/constants";
import { requirePageUser } from "@/lib/auth/page-guard";
import { getTodayReviewList } from "@/lib/domain/learning-service";
import { getRecentStories } from "@/lib/domain/story-query-service";
import { Link } from "@/i18n/navigation";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const locale = await getLocale();
  const user = await requirePageUser(locale, `/${locale}`);
  const t = await getTranslations("Home");

  const [dueWords, recentStories] = await Promise.all([
    getTodayReviewList(user.id, DEFAULT_WORD_BOOK_ID).catch(() => []),
    getRecentStories(5, user.id).catch(() => []),
  ]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-7 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="max-w-2xl text-zinc-800">{t("subtitle")}</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/generate" className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400">
          <h2 className="mb-2 text-lg font-semibold">{t("cards.generate.title")}</h2>
          <p className="text-zinc-800">{t("cards.generate.description")}</p>
        </Link>
        <Link href="/review" className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400">
          <h2 className="mb-2 text-lg font-semibold">{t("cards.review.title")}</h2>
          <p className="text-zinc-800">{t("cards.review.description")}</p>
        </Link>
        <Link href="/progress" className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400">
          <h2 className="mb-2 text-lg font-semibold">{t("cards.progress.title")}</h2>
          <p className="text-zinc-800">{t("cards.progress.description")}</p>
        </Link>
        <Link href="/dictionary" className="rounded-lg border border-zinc-200 bg-white p-5 text-sm shadow-sm transition hover:border-zinc-400">
          <h2 className="mb-2 text-lg font-semibold">{t("cards.dictionary.title")}</h2>
          <p className="text-zinc-800">{t("cards.dictionary.description")}</p>
        </Link>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-5 text-sm shadow-sm">
          <h2 className="mb-2 text-lg font-semibold">{t("cards.dueToday")}</h2>
          <p className="text-3xl font-bold">{dueWords.length}</p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-semibold">{t("duePreview.title")}</h3>
          {dueWords.length === 0 ? (
            <p className="text-zinc-700">{t("duePreview.empty")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {dueWords.slice(0, 10).map((item) => (
                <li key={item.wordId} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                  <span className="font-medium">{item.word}</span>
                  <span className="text-zinc-700">{t("duePreview.score", { score: item.familiarityScore })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-lg font-semibold">{t("recentStories.title")}</h3>
          {recentStories.length === 0 ? (
            <p className="text-zinc-700">{t("recentStories.empty")}</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {recentStories.map((story) => (
                <li key={story.id} className="rounded border border-zinc-100 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium">{story.id}</span>
                    <span className="text-zinc-700">{new Date(story.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-zinc-800">{story.paragraphs[0]?.en ?? ""}</p>
                  <Link href={`/story/${story.id}`} className="mt-2 inline-block text-sm font-medium text-zinc-900 underline">
                    {t("recentStories.continue")}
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
