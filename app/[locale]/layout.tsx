import type { ReactNode } from "react";

import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";

import { LanguageSwitcher } from "@/components/language-switcher";
import { MobileNavSheet } from "@/components/mobile-nav-sheet";
import { UserNav } from "@/components/user-nav";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getOptionalServerUser } from "@/lib/auth/session";

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const messages = await getMessages();
  const user = await getOptionalServerUser();
  const navUser = user
    ? {
        email: user.email,
        role: user.role,
      }
    : null;

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <div className="min-h-screen bg-zinc-50">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-6 sm:py-4">
          <Link href="/" className="text-sm font-semibold text-zinc-700">
            StoryLex
          </Link>
          <div className="hidden items-center gap-3 lg:flex">
            <LanguageSwitcher />
            <UserNav user={navUser} />
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <LanguageSwitcher compact />
            <MobileNavSheet user={navUser} />
          </div>
        </header>
        {children}
      </div>
    </NextIntlClientProvider>
  );
}
