import { getLocale, getTranslations } from "next-intl/server";

import { requirePageUser } from "@/lib/auth/page-guard";
import { getProgressSummary } from "@/lib/domain/learning-service";
import { Link } from "@/i18n/navigation";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const locale = await getLocale();
  const user = await requirePageUser(locale, `/${locale}/progress`);
  const t = await getTranslations("ProgressPage");
  const common = await getTranslations("Common");

  const summary = await getProgressSummary(user.id).catch(() => ({
    totalTrackedWords: 0,
    familiarityDistribution: Array.from({ length: 6 }, (_, score) => ({ score, count: 0 })),
    topWrongWords: [] as Array<{ wordId: string; word: string; wrongCount: number; familiarityScore: number }>,
  }));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-800 underline">
          {common("backHome")}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-zinc-800">{t("subtitle")}</p>
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">{t("distribution.title")}</h2>
          <p className="mb-3 text-sm text-zinc-800">{t("distribution.total", { count: summary.totalTrackedWords })}</p>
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
          <h2 className="mb-3 text-lg font-semibold">{t("wrongWords.title")}</h2>
          {summary.topWrongWords.length === 0 ? (
            <p className="text-sm text-zinc-700">{t("wrongWords.empty")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {summary.topWrongWords.map((item) => (
                <li key={item.wordId} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                  <span className="font-medium">{item.word}</span>
                  <span className="text-zinc-700">{t("wrongWords.item", { count: item.wrongCount })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
