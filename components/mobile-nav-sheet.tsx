"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Link, useRouter } from "@/i18n/navigation";

type Props = {
  user: {
    email: string | null;
    role: "user" | "admin";
  } | null;
};

export function MobileNavSheet({ user }: Props) {
  const t = useTranslations("Layout.mobileMenu");
  const locale = useLocale();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const previousOpenRef = useRef(false);

  useEffect(() => {
    if (previousOpenRef.current && !open) {
      triggerRef.current?.focus();
    }
    previousOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const signOut = async () => {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setOpen(false);
      router.replace("/login", { locale: locale as "zh" | "en" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t("open")}
        aria-expanded={open}
        aria-controls="mobile-nav-sheet"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 w-9 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-800"
      >
        <span className="text-lg leading-none">≡</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("title")}>
          <button
            type="button"
            aria-label={t("close")}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-zinc-900/35"
          />
          <aside
            id="mobile-nav-sheet"
            className="absolute right-0 top-0 h-full w-[82vw] max-w-xs overflow-y-auto border-l border-zinc-200 bg-white p-4 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm font-semibold text-zinc-900">{t("title")}</p>
              <button
                type="button"
                aria-label={t("close")}
                onClick={() => setOpen(false)}
                className="rounded border border-zinc-300 px-2 py-1 text-xs text-zinc-700"
              >
                {t("close")}
              </button>
            </div>

            <div className="mb-4 rounded border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
              {user?.email ?? t("anonymous")}
            </div>

            <nav className="space-y-2">
              <Link
                href="/dictionary"
                onClick={() => setOpen(false)}
                className="block rounded border border-zinc-200 px-3 py-2 text-sm text-zinc-800"
              >
                {t("dictionary")}
              </Link>

              {!user ? (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="block rounded border border-zinc-200 px-3 py-2 text-sm text-zinc-800"
                >
                  {t("login")}
                </Link>
              ) : null}

              {user?.role === "admin" ? (
                <Link
                  href="/admin/invites"
                  onClick={() => setOpen(false)}
                  className="block rounded border border-zinc-200 px-3 py-2 text-sm text-zinc-800"
                >
                  {t("admin")}
                </Link>
              ) : null}

              {user ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void signOut()}
                  className="block w-full rounded border border-zinc-300 px-3 py-2 text-left text-sm text-zinc-800 disabled:opacity-50"
                >
                  {loading ? t("signingOut") : t("logout")}
                </button>
              ) : null}
            </nav>
          </aside>
        </div>
      ) : null}
    </>
  );
}
