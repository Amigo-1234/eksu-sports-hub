"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MatchRow } from "@/components/match/MatchRow";
import { TeamCrest } from "@/components/team/TeamCrest";
import { MatchGroupSkeleton } from "@/components/ui/Skeleton";
import { ChevronRightIcon, StarIcon } from "@/components/ui/icons";
import { teamCardMatch } from "@/lib/match";
import type { PickerTeam } from "@/lib/picker";
import { MyTeamStar } from "./MyTeamStar";
import { useMyTeams } from "./my-teams";
import { EARLY, useTeamsData } from "./teams-data";

const NONE = { teams: [], groups: [], matches: [], now: 0 };
const HEIGHT_KEY = "eksu-my-teams-h";
const RESERVE = `try{var n=(localStorage.getItem("eksu-my-teams-v1")||"").split(",").filter(Boolean).length,h=+localStorage.getItem("${HEIGHT_KEY}")||((localStorage.getItem("eksu-my-teams-v1")||"[]").length>2?36+86*n:0);if(h>0&&h<900)document.currentScript.parentElement.style.minHeight=h+"px";${EARLY}}catch(e){}`;

/**
 * Home page "My Teams": each starred team's live, next or last match, first
 * thing on the page. With no teams yet, a prompt to pick some.
 */
export function MyTeamsSection() {
  const mine = useMyTeams();
  const [picking, setPicking] = useState(false);
  const { data, failed, retry } = useTeamsData(mine.length > 0 || picking);
  const { teams, groups, matches, now: serverNow } = data ?? NONE;
  const byId = new Map(teams.map((t) => [t.id, t]));
  const myTeams = mine.map((id) => byId.get(id)).filter((t): t is PickerTeam => !!t);

  // One row per match (two starred teams may meet).
  const seen = new Set<string>();

  // The teams are known only in the browser, so the server sends the "pick your
  // teams" box. Remember how tall the list was: RESERVE keeps that much room
  // before the page paints (about a row per team the first time), and nothing below moves when the teams appear.
  const section = useRef<HTMLElement>(null);
  const shown = myTeams.length;
  const waiting = !data && mine.length > 0;
  useEffect(() => {
    const el = section.current;
    if (!el || waiting) return;
    if (shown === 0) {
      const t = setTimeout(() => {
        el.style.minHeight = "";
        try {
          localStorage.removeItem(HEIGHT_KEY);
        } catch {
          /* private mode */
        }
      }, 5000); // followed teams can arrive a moment later
      return () => clearTimeout(t);
    }
    el.style.minHeight = "";
    try {
      localStorage.setItem(HEIGHT_KEY, String(el.offsetHeight));
    } catch {
      /* private mode */
    }
  }, [shown, waiting]);

  return (
    <section ref={section} suppressHydrationWarning aria-labelledby="my-teams" className="mb-5">
      <script dangerouslySetInnerHTML={{ __html: RESERVE }} />
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 id="my-teams" className="flex items-center gap-1.5 text-[18px] leading-tight font-bold tracking-[-0.01em]">
          <StarIcon size={18} filled className="text-accent-500" /> My teams
        </h2>
        {myTeams.length > 0 && (
          <button type="button" onClick={() => setPicking(true)} className="text-sm font-bold text-brand-fg hover:underline">
            Edit
          </button>
        )}
      </div>
      {waiting ? (
        failed ? (
          <button type="button" onClick={retry} className="flex min-h-14 w-full items-center justify-between rounded-card border border-line bg-surface px-4 text-left text-sm">
            Your teams could not be loaded. <span className="font-bold text-brand-fg">Try again</span>
          </button>
        ) : (
          <MatchGroupSkeleton rows={Math.min(mine.length, 4)} />
        )
      ) : myTeams.length === 0 ? (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex w-full items-center gap-3 rounded-card border border-dashed border-line bg-surface px-4 py-3.5 text-left transition-colors hover:border-brand-300 hover:bg-brand-50"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-100 text-accent-500" aria-hidden="true">
            <StarIcon size={20} filled />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">Pick your teams</span>
            <span className="block text-xs text-ink-muted">Your faculty or club&apos;s matches, first thing every time you open the site.</span>
          </span>
          <ChevronRightIcon size={18} className="shrink-0 text-ink-faint" />
        </button>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {myTeams.map((t) => {
            const m = teamCardMatch(matches, t.id);
            if (m && seen.has(m.id)) return null;
            if (m) seen.add(m.id);
            return (
              <li key={t.id}>
                {m ? (
                  <MatchRow match={m} serverNow={serverNow} showCompetition showDate />
                ) : (
                  <Link href={`/teams/${t.id}`} className="flex items-center gap-3 px-3 py-3 hover:bg-subtle">
                    <TeamCrest team={t} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold">{t.name}</span>
                    <span className="text-xs text-ink-faint">No matches scheduled</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <TeamPicker open={picking} onClose={() => setPicking(false)} teams={byId} groups={groups} state={data ? undefined : failed ? "failed" : "loading"} onRetry={retry} />
    </section>
  );
}

export function TeamPicker({
  open,
  onClose,
  teams,
  groups,
  state,
  onRetry,
}: {
  open: boolean;
  onClose: () => void;
  teams: Map<string, PickerTeam>;
  groups: { name: string; teamIds: string[] }[];
  /** While the list itself is still on its way. */
  state?: "loading" | "failed";
  onRetry?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const match = (t: PickerTeam) => !q.trim() || `${t.name} ${t.shortName} ${t.code}`.toLowerCase().includes(q.trim().toLowerCase());

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="pick-teams-title"
      className="m-auto mb-0 max-h-[85dvh] w-full max-w-lg rounded-t-2xl bg-canvas p-0 text-ink backdrop:bg-black/50 sm:mb-auto sm:rounded-2xl"
    >
      <div className="sticky top-0 z-10 border-b border-line bg-canvas px-4 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <h2 id="pick-teams-title" className="font-display text-xl font-extrabold uppercase">
            Pick your teams
          </h2>
          <button type="button" onClick={onClose} className="h-9 rounded-full bg-brand-700 px-4 text-sm font-bold text-white">
            Done
          </button>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search teams"
          aria-label="Search teams"
          className="mt-3 h-11 w-full rounded-xl border border-line bg-surface px-3 text-[16px] outline-none ring-brand-500/30 focus:border-brand-500 focus:ring-2"
        />
      </div>
      <div className="min-h-[45dvh] px-4 pb-6">
        {state === "loading" && <p role="status" className="pt-6 text-center text-sm text-ink-muted">Loading teams…</p>}
        {state === "failed" && (
          <p role="alert" className="pt-6 text-center text-sm">
            The teams could not be loaded.{" "}
            <button type="button" onClick={onRetry} className="font-bold text-brand-fg underline">Try again</button>
          </p>
        )}
        {/* Built only when opened: the list is long and most visits never need it. */}
        {open && groups.map((g) => {
          const list = g.teamIds.map((id) => teams.get(id)).filter((t): t is PickerTeam => !!t && match(t));
          if (!list.length) return null;
          return (
            <section key={g.name} className="mt-4">
              <h3 className="mb-1 text-xs font-bold tracking-wide text-ink-muted uppercase">{g.name}</h3>
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                {list.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-1 pr-1.5 pl-3">
                    <TeamCrest team={t} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.name}</span>
                    <MyTeamStar teamId={t.id} teamName={t.name} compact />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </dialog>
  );
}
