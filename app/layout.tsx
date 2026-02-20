import type { Metadata } from "next";
import { headers } from "next/headers";
import { hasLocale } from "next-intl";

import { routing } from "@/i18n/routing";
import "./globals.css";

export const metadata: Metadata = {
  title: "StoryLex",
  description: "Contextual vocabulary learning with story generation and SRS review.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headersList = await headers();
  const requestedLocale = headersList.get("x-next-intl-locale");
  const locale = hasLocale(routing.locales, requestedLocale) ? requestedLocale : routing.defaultLocale;

  return (
    <html lang={locale}>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
