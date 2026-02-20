import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { getOptionalServerUser } from "@/lib/auth/session";

type Props = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const locale = await getLocale();
  const t = await getTranslations("LoginPage");
  const user = await getOptionalServerUser();
  const params = await searchParams;

  if (user) {
    redirect(params.next || `/${locale}`);
  }

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-zinc-800">{t("subtitle")}</p>
      </header>

      <LoginForm locale={locale} nextPath={params.next} errorCode={params.error} />
    </main>
  );
}
