import Link from "next/link";
import type { Team } from "@/lib/types";
import { teamPath } from "@/lib/seo";

const groups = [
  { name: "Group A", teams: ["Faculty of Arts", "Faculty of Engineering", "Faculty of Pharmacy", "Faculty of Education"] },
  { name: "Group B", teams: ["Faculty of Social Sciences", "Faculty of Basic Medical Sciences", "Faculty of Management Sciences", "Faculty of Physical Sciences"] },
  { name: "Group C", teams: ["Faculty of Law", "Faculty of Multidisciplinary Studies", "Faculty of Life Sciences"] },
  { name: "Group D", teams: ["Faculty of Clinical Sciences", "Faculty of Agriculture", "Directorate of Part-Time Studies"] },
];

const teamLabels: Record<string, string[]> = {
  "Faculty of Arts": ["Arts"],
  "Faculty of Engineering": ["Engineering"],
  "Faculty of Pharmacy": ["Pharmacy"],
  "Faculty of Education": ["Education"],
  "Faculty of Social Sciences": ["Social Sciences"],
  "Faculty of Basic Medical Sciences": ["Basic Medical Sciences"],
  "Faculty of Management Sciences": ["Management Sciences"],
  "Faculty of Physical Sciences": ["Physical Sciences"],
  "Faculty of Law": ["Law"],
  "Faculty of Multidisciplinary Studies": ["Multidisciplinary Studies"],
  "Faculty of Life Sciences": ["Life Sciences"],
  "Faculty of Clinical Sciences": ["Clinical Sciences"],
  "Faculty of Agriculture": ["Agriculture"],
  "Directorate of Part-Time Studies": ["Directorate of Part-Time Studies", "Part-Time Studies"],
};

export function VcCupGroupDraw({ teams }: { teams: Team[] }) {
  return (
    <section aria-labelledby="vc-group-draw" className="overflow-hidden rounded-card border border-[#d3ac53]/50 bg-gradient-to-br from-[#0b203d] via-[#112d4b] to-[#07162a] p-4 text-white shadow-card sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-300">VC Cup 2026/2027</p>
          <h2 id="vc-group-draw" className="mt-1 font-display text-2xl font-extrabold uppercase tracking-wide">Official group stage draw</h2>
          <p className="mt-1 text-sm text-slate-300">14 teams across four groups</p>
        </div>
        <Link href="/news/vc-cup-2026-2027-official-group-stage-draw" className="rounded-full border border-amber-300/50 px-4 py-2 text-sm font-bold text-amber-100 hover:bg-white/10">Draw announcement</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.map((group) => (
          <section key={group.name} aria-label={group.name} className="rounded-xl border border-white/15 bg-slate-950/40 p-4">
            <h3 className="border-b border-amber-300/40 pb-2 font-display text-lg font-extrabold uppercase tracking-widest text-amber-300">{group.name}</h3>
            <ol className="mt-2 space-y-1.5">
              {group.teams.map((name, i) => {
                const labels = teamLabels[name];
                const team = teams.find((t) => labels.includes(t.name));
                return <li key={name} className="flex items-center gap-3 text-sm font-semibold leading-snug"><span className="w-5 shrink-0 text-xs tabular-nums text-slate-400">{String(i + 1).padStart(2, "0")}</span>{team ? <Link href={teamPath(team)} className="hover:text-amber-200 hover:underline">{name}</Link> : <span>{name}</span>}</li>;
              })}
            </ol>
          </section>
        ))}
      </div>
      <Link href="/competitions/d3b85d22-d8f9-4dbd-ae86-6f33d18367ae/table" className="mt-4 inline-flex text-sm font-bold text-amber-200 hover:underline">View group standings →</Link>
    </section>
  );
}
