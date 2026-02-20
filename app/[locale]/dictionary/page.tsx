import { getLocale, getTranslations } from "next-intl/server";

import { DictionaryBrowser } from "@/components/dictionary-browser";
import { Link } from "@/i18n/navigation";
import { requirePageUser } from "@/lib/auth/page-guard";

export default async function DictionaryPage() {
  const locale = await getLocale();
  await requirePageUser(locale, `/${locale}/dictionary`);

  const t = await getTranslations("DictionaryPage");
  const common = await getTranslations("Common");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-800 underline">
          {common("backHome")}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-zinc-800">{t("subtitle")}</p>
      </header>

      <DictionaryBrowser />
    </main>
  );
}
