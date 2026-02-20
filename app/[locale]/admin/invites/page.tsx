import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AdminInvitesPanel } from "@/components/admin-invites-panel";
import { requirePageUser } from "@/lib/auth/page-guard";

export default async function AdminInvitesPage() {
  const locale = await getLocale();
  const user = await requirePageUser(locale, `/${locale}/admin/invites`);
  const t = await getTranslations("AdminInvitesPage");

  if (user.role !== "admin") {
    redirect(`/${locale}`);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-zinc-800">{t("subtitle")}</p>
      </header>

      <AdminInvitesPanel />
    </main>
  );
}
