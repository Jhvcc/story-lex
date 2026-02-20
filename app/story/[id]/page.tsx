import Link from "next/link";
import { notFound } from "next/navigation";

import { StoryLearningPanel } from "@/components/story-learning-panel";
import { getStoryById } from "@/lib/domain/story-query-service";

export const dynamic = "force-dynamic";

export default async function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const story = await getStoryById(id);

  if (!story) {
    notFound();
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-600 underline">
          返回首页
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">学习故事 {story.id}</h1>
        <p className="text-sm text-zinc-600">
          level={story.level} | status={story.status} | created={new Date(story.createdAt).toLocaleString()}
        </p>
        <Link
          href={`/api/story/${story.id}/feedback-trace`}
          target="_blank"
          className="inline-block text-sm text-zinc-700 underline"
        >
          查看反馈链路（JSON）
        </Link>
      </header>

      <StoryLearningPanel
        storyId={story.id}
        paragraphs={story.paragraphs.map((paragraph) => ({ en: paragraph.en, zh: paragraph.zh }))}
        words={story.storyWords.map((item) => ({ wordId: item.wordId, text: item.word.text }))}
      />
    </main>
  );
}
