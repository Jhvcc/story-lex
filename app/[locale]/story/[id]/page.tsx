import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { StoryLearningPanel } from "@/components/story-learning-panel";
import { Link } from "@/i18n/navigation";
import { requirePageUser } from "@/lib/auth/page-guard";
import { getStoryById } from "@/lib/domain/story-query-service";

export const dynamic = "force-dynamic";

export default async function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const user = await requirePageUser(locale, `/${locale}/story/${id}`);
  const t = await getTranslations("StoryPage");
  const common = await getTranslations("Common");

  const story = await getStoryById(id);

  if (!story || story.userId !== user.id) {
    notFound();
  }

  const localeForDate = locale === "zh" ? "zh-CN" : "en-US";
  const statusLabel = (() => {
    switch (story.status) {
      case "generated":
      case "validated":
      case "published":
      case "learned":
      case "fallback":
        return t(`status.${story.status}`);
      default:
        return story.status;
    }
  })();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-800 underline">
          {common("backHome")}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t("title", { id: story.id })}</h1>
        <p className="text-sm text-zinc-800">
          {t("meta", {
            level: story.level,
            status: statusLabel,
            createdAt: new Date(story.createdAt).toLocaleString(localeForDate),
          })}
        </p>
        <a
          href={`/api/story/${story.id}/feedback-trace`}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-sm text-zinc-700 underline"
        >
          {t("trace")}
        </a>
      </header>

      <StoryLearningPanel
        storyId={story.id}
        paragraphs={story.paragraphs.map((paragraph) => ({
          en: paragraph.en,
          zh: paragraph.zh,
          highlightedWords: Array.isArray(paragraph.highlightedWords)
            ? paragraph.highlightedWords.filter((word): word is string => typeof word === "string")
            : [],
        }))}
        words={story.storyWords.map((item) => ({
          wordId: item.wordId,
          text: item.word.text,
        }))}
      />
    </main>
  );
}
