import { getTranslations } from "next-intl/server";

import { DEFAULT_WORD_BOOK_ID, SEED_USER_ID } from "@/lib/constants";
import { getTodayReviewList } from "@/lib/domain/learning-service";
import { Link } from "@/i18n/navigation";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const t = await getTranslations("ReviewPage");
  const common = await getTranslations("Common");
  const dueWords = await getTodayReviewList(SEED_USER_ID, DEFAULT_WORD_BOOK_ID).catch(() => []);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-600 underline">
          {common("backHome")}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-zinc-600">{t("subtitle")}</p>
      </header>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <p className="mb-4 text-sm text-zinc-600">{t("count", { count: dueWords.length })}</p>
        {dueWords.length === 0 ? (
          <p className="text-zinc-500">{t("empty")}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {dueWords.map((word) => (
              <li key={word.wordId} className="flex items-center justify-between rounded border border-zinc-100 px-3 py-2">
                <span className="font-medium">{word.word}</span>
                <span className="text-zinc-500">{t("item", { score: word.familiarityScore, wrongCount: word.wrongCount })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
