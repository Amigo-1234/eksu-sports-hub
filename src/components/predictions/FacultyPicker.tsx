"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NameForm } from "@/components/fan/NameForm";
import type { FacultyBoard } from "@/lib/fan/league";

/** Choose (or switch) the faculty you support. Rules are enforced by the server. */
export function FacultyPicker({ faculties, me, signedIn: initialSignedIn }: { faculties: FacultyBoard["faculties"]; me: FacultyBoard["me"]; signedIn: boolean }) {
  const router = useRouter();
  const [choice, setChoice] = useState(me?.faculty_id ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [askName, setAskName] = useState(false);

  async function save() {
    if (!signedIn) return setAskName(true);
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/fan/league", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "support", faculty_id: choice }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) return setAskName(true);
      if (!res.ok) return setMsg({ ok: false, text: data.error ?? "Could not save. Try again." });
      setMsg({ ok: true, text: "You're in! Your points now count for this faculty." });
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "You're offline. Try again when you're connected." });
    } finally {
      setBusy(false);
    }
  }

  if (askName && !signedIn) {
    return (
      <div className="rounded-card border border-brand-200 bg-brand-50 p-4">
        <NameForm label="First, pick a nickname for the leaderboard" onSignedIn={() => (setSignedIn(true), setAskName(false))} />
      </div>
    );
  }
  return (
    <div className="rounded-card border border-brand-200 bg-brand-50 p-4">
      <label htmlFor="fac-pick" className="text-sm font-bold">
        {me ? `You support ${me.name}` : "Which faculty do you support?"}
      </label>
      <div className="mt-2 flex gap-2">
        <select id="fac-pick" value={choice} onChange={(e) => setChoice(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[15px]">
          <option value="">Choose a faculty…</option>
          {faculties.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={save} disabled={busy || !choice || choice === me?.faculty_id} className="h-11 rounded-lg bg-brand-700 px-4 text-sm font-extrabold text-white disabled:opacity-50">
          {busy ? "Saving…" : me ? "Switch" : "Support"}
        </button>
      </div>
      {msg && (
        <p role="status" className={`mt-2 text-sm font-semibold ${msg.ok ? "text-win" : "text-live"}`}>
          {msg.text}
        </p>
      )}
      <p className="mt-2 text-xs text-ink-muted">You don&apos;t have to study there. You can switch once every 14 days; points stay with the faculty you earned them for.</p>
    </div>
  );
}
