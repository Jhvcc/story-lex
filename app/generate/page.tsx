import Link from "next/link";

import { GenerateForm } from "@/components/generate-form";

export default function GeneratePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-12">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-600 underline">
          返回首页
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">生成故事</h1>
        <p className="text-zinc-600">调用 Wordbook / Picker / Story / Quality Gate 全链路生成。</p>
      </header>
      <GenerateForm />
    </main>
  );
}
