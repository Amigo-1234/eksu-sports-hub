import { GoArrow } from "@/components/ui/GoArrow";
import Link from "next/link";
import { TeamCrest } from "@/components/team/TeamCrest";
import { teamPath } from "@/lib/seo";
import type { Team } from "@/lib/types";
import { drawTeamAliases, splitFacultyName, VC_CUP_GROUPS } from "@/lib/vc-cup-draw";

/** The official group-stage draw as four premium group cards. */
export function VcCupDraw({ teams, tableHref }: { teams: Team[]; tableHref: string }) {
  return (
    <section aria-labelledby="vc-draw" className="space-y-3">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-accent-700 uppercase">Official group stage draw</p>
          <h2 id="vc-draw" className="font-display text-2xl leading-tight font-extrabold uppercase">The groups</h2>
        </div>
        <Link href="/news/vc-cup-2026-2027-official-group-stage-draw" className="shrink-0 text-sm font-bold text-brand-fg hover:underline">
          Draw story<GoArrow />
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {VC_CUP_GROUPS.map((g) => {
          const letter = g.name.slice(-1);
          return (
            <section
              key={g.name}
              aria-label={g.name}
              className="relative overflow-hidden rounded-[18px] bg-[linear-gradient(160deg,#10284f_0%,#0a1730_60%,#060b17_100%)] p-4 text-white shadow-[0_10px_30px_-14px_rgba(3,10,30,.7)] ring-1 ring-[#f1c55a]/25"
            >
              <span aria-hidden="true" className="pointer-events-none absolute -right-1 -bottom-8 font-display text-[120px] leading-none font-extrabold text-transparent [-webkit-text-stroke:1.5px_rgba(241,197,90,.22)]">
                {letter}
              </span>
              <div className="relative flex items-center gap-2.5 border-b border-[#f1c55a]/25 pb-2.5">
                <span className="grid size-9 place-items-center rounded-lg bg-gradient-to-b from-[#fff1c2] via-[#e9b949] to-[#a8761c] font-display text-xl font-extrabold text-[#081429]">
                  {letter}
                </span>
                <h3 className="font-display text-lg font-extrabold tracking-[0.12em] uppercase">{g.name}</h3>
              </div>
              <ol className="relative mt-2 space-y-1">
                {g.teams.map((name, i) => {
                  const team = teams.find((t) => drawTeamAliases(name).includes(t.name));
                  const { prefix, short } = splitFacultyName(name);
                  const body = (
                    <>
                      <span className="w-4 shrink-0 text-xs font-bold text-white/40 tabular-nums">{i + 1}</span>
                      {team ? <TeamCrest team={team} size="sm" /> : <span className="size-6 shrink-0 rounded-full bg-white/10" />}
                      <span className="min-w-0 leading-tight">
                        <span className="block text-[10px] font-semibold tracking-[0.14em] text-white/50 uppercase">{prefix}</span>
                        <span className="block text-[15px] font-bold">{short}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={name}>
                      {team ? (
                        <Link href={teamPath(team)} className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-white/[.07]">
                          {body}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 px-1.5 py-1.5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
      <Link href={tableHref} className="inline-flex px-1 text-sm font-bold text-brand-fg hover:underline">
        Group standings<GoArrow />
      </Link>
    </section>
  );
}
