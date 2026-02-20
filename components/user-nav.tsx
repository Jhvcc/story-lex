"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Link, useRouter } from "@/i18n/navigation";

type Props = {
  user: {
    email: string | null;
    role: "user" | "admin";
  } | null;
};

export function UserNav({ user }: Props) {
  const t = useTranslations("UserNav");
  const locale = useLocale();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  if (!user) {
    return (
      <Link href="/login" className="text-sm text-zinc-700 underline">
        {t("login")}
      </Link>
    );
  }

  const signOut = async () => {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setLoading(false);
      router.replace("/login", { locale: locale as "zh" | "en" });
    }
  };

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-zinc-700">{user.email ?? t("anonymous")}</span>
      <Link href="/dictionary" className="underline">
        {t("dictionary")}
      </Link>
      {user.role === "admin" ? (
        <Link href="/admin/invites" className="underline">
          {t("admin")}
        </Link>
      ) : null}
      <button
        type="button"
        disabled={loading}
        onClick={() => void signOut()}
        className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-50"
      >
        {loading ? t("signingOut") : t("logout")}
      </button>
    </div>
  );
}
