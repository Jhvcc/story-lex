"use client";

import { FormEvent, useState } from "react";
import { useTranslations } from "next-intl";

type Props = {
  locale: string;
  nextPath?: string;
  errorCode?: string;
};

export function LoginForm({ locale, nextPath, errorCode }: Props) {
  const t = useTranslations("LoginPage");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(
    errorCode === "invalid_token"
      ? t("errors.invalidToken")
      : errorCode === "missing_token"
      ? t("errors.missingToken")
      : errorCode === "blocked"
      ? t("errors.blocked")
      : null,
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    setPreviewUrl(null);

    try {
      const response = await fetch("/api/auth/request-link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          locale,
          next: nextPath,
        }),
      });

      const payload = (await response.json()) as {
        accepted?: boolean;
        message?: string;
        previewUrl?: string;
        error?: { message?: string };
      };

      if (!response.ok || payload.error) {
        throw new Error(payload.error?.message || t("errors.submitFailed"));
      }

      if (payload.accepted) {
        setMessage(t("sentMessage"));
        setPreviewUrl(payload.previewUrl ?? null);
      } else {
        setMessage(t("pendingMessage"));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("errors.submitFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
      <label className="block text-sm font-medium text-zinc-700">
        {t("email")}
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-1 w-full rounded border border-zinc-300 px-3 py-2"
          placeholder="you@example.com"
        />
      </label>

      <button
        type="submit"
        disabled={loading}
        className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {loading ? t("submitting") : t("submit")}
      </button>

      {message ? <p className="whitespace-pre-wrap text-sm text-zinc-800">{message}</p> : null}
      {previewUrl ? (
        <p className="text-sm">
          <span className="mr-2 text-zinc-700">{t("previewLabel")}:</span>
          <a href={previewUrl} className="font-medium text-zinc-900 underline break-all">
            {previewUrl}
          </a>
        </p>
      ) : null}
    </form>
  );
}
