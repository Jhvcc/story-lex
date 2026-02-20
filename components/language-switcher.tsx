"use client";

import { useLocale, useTranslations } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LanguageSwitcher() {
  const t = useTranslations("Locale");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm shadow-sm">
      <span className="text-zinc-500">{t("label")}</span>
      {routing.locales.map((nextLocale) => {
        const active = locale === nextLocale;
        const localeLabelKey = nextLocale as "zh" | "en";
        return (
          <button
            key={nextLocale}
            type="button"
            onClick={() => router.replace(pathname, { locale: nextLocale as "zh" | "en" })}
            disabled={active}
            className={`rounded px-2 py-1 ${active ? "bg-zinc-900 text-white" : "text-zinc-700 hover:bg-zinc-100"}`}
          >
            {t(localeLabelKey)}
          </button>
        );
      })}
    </div>
  );
}
