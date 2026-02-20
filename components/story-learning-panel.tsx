"use client";

import { useMemo, useState } from "react";

type StoryWord = {
  wordId: string;
  text: string;
};

type Paragraph = {
  en: string;
  zh: string;
};

type Props = {
  storyId: string;
  words: StoryWord[];
  paragraphs: Paragraph[];
};

export function StoryLearningPanel({ storyId, words, paragraphs }: Props) {
  const [showZh, setShowZh] = useState(true);
  const [submittingLearn, setSubmittingLearn] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [learnMessage, setLearnMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [difficultyScore, setDifficultyScore] = useState(3);
  const [naturalnessScore, setNaturalnessScore] = useState(4);
  const [interestScore, setInterestScore] = useState(4);
  const [comment, setComment] = useState("");

  const [wordScores, setWordScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    words.forEach((word) => {
      initial[word.wordId] = 3;
    });
    return initial;
  });

  const mappedScores = useMemo(
    () =>
      words.map((word) => ({
        wordId: word.wordId,
        score: wordScores[word.wordId] ?? 3,
      })),
    [wordScores, words],
  );

  const submitLearning = async () => {
    setSubmittingLearn(true);
    setLearnMessage(null);

    try {
      const response = await fetch("/api/learn/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId,
          wordScores: mappedScores,
          timeSpentSec: 240,
          completed: true,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error?.message ?? "提交失败");
      }

      setLearnMessage(`提交成功，今日待复习 ${data.todayReviewList?.length ?? 0} 个词。`);
    } catch (error) {
      setLearnMessage(error instanceof Error ? error.message : "提交失败");
    } finally {
      setSubmittingLearn(false);
    }
  };

  const submitFeedback = async () => {
    setSubmittingFeedback(true);
    setFeedbackMessage(null);

    try {
      const response = await fetch("/api/story/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId,
          difficultyScore,
          naturalnessScore,
          interestScore,
          comment,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error || !data.saved) {
        throw new Error(data.error?.message ?? "反馈提交失败");
      }

      setFeedbackMessage("反馈已记录。下一轮生成会根据评分进行调优。");
    } catch (error) {
      setFeedbackMessage(error instanceof Error ? error.message : "反馈提交失败");
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <button
          type="button"
          onClick={() => setShowZh((value) => !value)}
          className="rounded border border-zinc-300 px-3 py-2 text-sm font-medium"
        >
          {showZh ? "隐藏中文" : "显示中文"}
        </button>

        <div className="space-y-3">
          {paragraphs.map((paragraph, index) => (
            <article key={index} className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
              <p className="text-sm leading-7 text-zinc-900">{paragraph.en}</p>
              {showZh ? <p className="mt-2 text-sm leading-7 text-zinc-600">{paragraph.zh}</p> : null}
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">逐词评分（SRS）</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {words.map((word) => (
            <label key={word.wordId} className="space-y-1 rounded border border-zinc-100 p-3 text-sm">
              <span className="block font-medium">{word.text}</span>
              <select
                value={wordScores[word.wordId] ?? 3}
                onChange={(event) =>
                  setWordScores((prev) => ({
                    ...prev,
                    [word.wordId]: Number(event.target.value),
                  }))
                }
                className="w-full rounded border border-zinc-300 px-2 py-1"
              >
                <option value={5}>记住 (5)</option>
                <option value={3}>模糊 (3)</option>
                <option value={1}>忘记 (1)</option>
              </select>
            </label>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={submitLearning}
            disabled={submittingLearn}
            className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {submittingLearn ? "提交中..." : "提交学习结果"}
          </button>
          {learnMessage ? <p className="text-sm text-zinc-600">{learnMessage}</p> : null}
        </div>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">故事体验反馈</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block">难度</span>
            <input
              type="number"
              min={1}
              max={5}
              value={difficultyScore}
              onChange={(event) => setDifficultyScore(Number(event.target.value))}
              className="w-full rounded border border-zinc-300 px-2 py-1"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block">自然度</span>
            <input
              type="number"
              min={1}
              max={5}
              value={naturalnessScore}
              onChange={(event) => setNaturalnessScore(Number(event.target.value))}
              className="w-full rounded border border-zinc-300 px-2 py-1"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block">趣味性</span>
            <input
              type="number"
              min={1}
              max={5}
              value={interestScore}
              onChange={(event) => setInterestScore(Number(event.target.value))}
              className="w-full rounded border border-zinc-300 px-2 py-1"
            />
          </label>
        </div>

        <label className="mt-3 block text-sm">
          <span className="mb-1 block">备注（可选）</span>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={3}
            className="w-full rounded border border-zinc-300 px-2 py-1"
          />
        </label>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={submitFeedback}
            disabled={submittingFeedback}
            className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {submittingFeedback ? "提交中..." : "提交体验反馈"}
          </button>
          {feedbackMessage ? <p className="text-sm text-zinc-600">{feedbackMessage}</p> : null}
        </div>
      </section>
    </div>
  );
}
