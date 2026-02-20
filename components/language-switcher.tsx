"use client";

import { useLocale, useTranslations } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

type Props = {
  compact?: boolean;
};

export function LanguageSwitcher({ compact = false }: Props) {
  const t = useTranslations("Locale");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div
      className={`inline-flex items-center rounded-lg border border-zinc-200 bg-white text-sm shadow-sm ${
        compact ? "gap-1 px-2 py-1.5" : "gap-2 px-3 py-2"
      }`}
    >
      {!compact ? <span className="text-zinc-700">{t("label")}</span> : null}
      {routing.locales.map((nextLocale) => {
        const active = locale === nextLocale;
        const localeLabelKey = nextLocale as "zh" | "en";
        return (
          <button
            key={nextLocale}
            type="button"
            onClick={() => router.replace(pathname, { locale: nextLocale as "zh" | "en" })}
            disabled={active}
            className={`rounded ${compact ? "px-1.5 py-1 text-xs" : "px-2 py-1"} ${
              active ? "bg-zinc-900 text-white" : "text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            {t(localeLabelKey)}
          </button>
        );
      })}
    </div>
  );
}
