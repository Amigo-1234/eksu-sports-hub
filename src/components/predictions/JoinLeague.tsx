"use client";

import { useRouter } from "next/navigation";
import { NameForm } from "@/components/fan/NameForm";

/** "Join the league": the existing light sign-in (a nickname is enough). */
export function JoinLeague() {
  const router = useRouter();
  return (
    <div className="rounded-card border border-brand-200 bg-brand-50 p-4">
      <NameForm label="Join the league — pick a nickname for the leaderboard" onSignedIn={() => router.refresh()} />
      <p className="mt-2 text-xs text-ink-muted">Only your nickname is ever shown. No email or phone needed.</p>
    </div>
  );
}
