"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

type Invitation = {
  id: string;
  email: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

type AccessRequest = {
  id: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
  rejectionReason: string | null;
};

export function AdminInvitesPanel() {
  const t = useTranslations("AdminInvitesPage");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = async () => {
    const [invRes, reqRes] = await Promise.all([
      fetch("/api/admin/invitations"),
      fetch("/api/admin/access-requests"),
    ]);

    const invPayload = (await invRes.json()) as { invitations?: Invitation[] };
    const reqPayload = (await reqRes.json()) as { accessRequests?: AccessRequest[] };

    setInvitations(invPayload.invitations ?? []);
    setRequests(reqPayload.accessRequests ?? []);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const createInvite = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, note }),
      });
      const payload = (await response.json()) as { invitationTokenPreview?: string; error?: { message?: string } };
      if (!response.ok || payload.error) {
        throw new Error(payload.error?.message || t("errors.createFailed"));
      }

      setMessage(`${t("inviteCreated")} ${payload.invitationTokenPreview ? `Token: ${payload.invitationTokenPreview}` : ""}`.trim());
      setEmail("");
      setNote("");
      await loadData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("errors.createFailed"));
    } finally {
      setLoading(false);
    }
  };

  const revokeInvite = async (id: string) => {
    await fetch(`/api/admin/invitations/${id}/revoke`, { method: "POST" });
    await loadData();
  };

  const approveRequest = async (id: string) => {
    const response = await fetch(`/api/admin/access-requests/${id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const payload = (await response.json()) as { invitationTokenPreview?: string };
    setMessage(`${t("requestApproved")} ${payload.invitationTokenPreview ? `Token: ${payload.invitationTokenPreview}` : ""}`.trim());
    await loadData();
  };

  const rejectRequest = async (id: string) => {
    await fetch(`/api/admin/access-requests/${id}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Not approved" }),
    });
    await loadData();
  };

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">{t("createTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="invitee@example.com"
            className="rounded border border-zinc-300 px-3 py-2"
          />
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("notePlaceholder")}
            className="rounded border border-zinc-300 px-3 py-2"
          />
        </div>
        <button
          type="button"
          onClick={() => void createInvite()}
          disabled={loading}
          className="mt-3 rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? t("submitting") : t("create")}
        </button>
        {message ? <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-800">{message}</p> : null}
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">{t("pendingRequests")}</h2>
        <ul className="space-y-2 text-sm">
          {requests.filter((item) => item.status === "pending").map((item) => (
            <li key={item.id} className="rounded border border-zinc-100 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{item.email}</p>
                  <p className="text-zinc-700">{new Date(item.requestedAt).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void approveRequest(item.id)}
                    className="rounded border border-zinc-300 px-2 py-1"
                  >
                    {t("approve")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void rejectRequest(item.id)}
                    className="rounded border border-zinc-300 px-2 py-1"
                  >
                    {t("reject")}
                  </button>
                </div>
              </div>
            </li>
          ))}
          {requests.filter((item) => item.status === "pending").length === 0 ? (
            <li className="text-zinc-700">{t("emptyRequests")}</li>
          ) : null}
        </ul>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">{t("invitations")}</h2>
        <ul className="space-y-2 text-sm">
          {invitations.map((item) => (
            <li key={item.id} className="rounded border border-zinc-100 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{item.email}</p>
                  <p className="text-zinc-700">
                    {t("inviteMeta", {
                      expiresAt: new Date(item.expiresAt).toLocaleString(),
                      used: item.usedAt ? t("yes") : t("no"),
                      revoked: item.revokedAt ? t("yes") : t("no"),
                    })}
                  </p>
                </div>
                {!item.usedAt && !item.revokedAt ? (
                  <button
                    type="button"
                    onClick={() => void revokeInvite(item.id)}
                    className="rounded border border-zinc-300 px-2 py-1"
                  >
                    {t("revoke")}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
          {invitations.length === 0 ? <li className="text-zinc-700">{t("emptyInvites")}</li> : null}
        </ul>
      </section>
    </div>
  );
}
