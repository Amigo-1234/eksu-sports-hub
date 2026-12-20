import { TeamFollowButton } from "@/components/notifications/TeamFollowButton";
import { FollowTeamButton } from "@/components/team/FollowTeamButton";
import { BellIcon } from "@/components/ui/icons";

/** "Follow X for goal alerts" box: the follow button plus phone alerts. Highlighted when opened from a ?follow=1 link. */
export function FollowPrompt({ teamId, teamName, highlight = false, compact = false }: { teamId: string; teamName: string; highlight?: boolean; compact?: boolean }) {
  return (
    <section
      id="follow"
      aria-labelledby="follow-h"
      className={`scroll-mt-24 rounded-card border bg-surface ${compact ? "p-3" : "p-4"} ${highlight ? "border-brand-600 ring-2 ring-brand-600/25" : "border-line"}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-700 text-white" aria-hidden="true">
          <BellIcon size={18} />
        </span>
        <div className="min-w-0">
          <h2 id="follow-h" className="font-display text-[17px] leading-tight font-extrabold uppercase">
            Follow {teamName}
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">Goal alerts, line-ups and every result first, right on your phone.</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <FollowTeamButton teamId={teamId} teamName={teamName} initialCount={null} />
        <TeamFollowButton teamId={teamId} teamName={teamName} />
      </div>
    </section>
  );
}
