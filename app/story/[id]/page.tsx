import { redirect } from "next/navigation";

export default async function StoryRedirectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/zh/story/${id}`);
}
