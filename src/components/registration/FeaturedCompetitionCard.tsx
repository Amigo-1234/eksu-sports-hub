import Link from "next/link";
import { formatWatDateTime } from "@/lib/admin/time";
import { isFacultyOnly, KIND_LABEL, type Phase, type PortalWindow } from "@/lib/registration/application-types";
import { VC_CUP_KICKOFF } from "@/lib/registration/vc-cup";
import { WindowCountdown } from "./WindowCountdown";
import { VcCupWhatsAppInvite } from "./VcCupWhatsAppInvite";

const LABEL: Record<Phase, string> = { open: "Open", soon: "Coming soon", closed: "Closed" };
const btn = "inline-flex h-12 items-center justify-center rounded-lg px-5 text-sm font-bold";

/** Dedicated competition card (team applications): tournament details, status, rules, apply button. */
export function FeaturedCompetitionCard({ w, now }: { w: PortalWindow; now: number }) {
  const label = LABEL[w.phase];
  const facultyOnly = isFacultyOnly(w);
  const isVcCup = /vc cup/i.test(w.competition.short_name);
  return (
    <li className="overflow-hidden rounded-card bg-brand-800 text-white shadow-sm">
      <div className="h-1.5 bg-accent-500" aria-hidden="true" />
      {isVcCup && (
        // eslint-disable-next-line @next/next/no-img-element -- static poster
        <img src="/vc-cup-poster.jpg" alt="VC Cup: EKSU Inter-Faculty Football Championship poster (Students' Union, EKSU)" width={1000} height={1333} className="h-auto w-full" />
      )}
      <div className="relative p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-bold tracking-[0.18em] text-accent-400 uppercase">
            {facultyOnly ? "Inter-faculty" : "Team registration"} · {w.season.name}
          </p>
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-extrabold uppercase ${w.phase === "open" ? "bg-win text-white" : w.phase === "soon" ? "bg-accent-500 text-ink" : "bg-white/15 text-white"}`}
          >
            {label}
          </span>
        </div>
        <h2 className="mt-2 font-display text-[28px] leading-[1.05] font-extrabold uppercase sm:text-4xl">
          <Link href={`/register/${w.slug}`} className="hover:underline">
            {w.competition.name}
          </Link>
        </h2>
        {w.competition.short_name && w.competition.short_name !== w.competition.name && (
          <p className="mt-1 font-display text-2xl font-extrabold text-accent-400 uppercase">{w.competition.short_name}</p>
        )}
        {isVcCup && (
          <div className="mt-4 rounded-lg border border-accent-400/50 bg-white/5 px-4 py-3">
            <p className="text-xs font-bold tracking-wide text-accent-400 uppercase">Tournament kick-off</p>
            <p className="mt-0.5 font-display text-2xl leading-tight font-extrabold uppercase">{VC_CUP_KICKOFF.postponed ? "Postponed" : VC_CUP_KICKOFF.date}</p>
            <p className="text-sm font-semibold">
              {VC_CUP_KICKOFF.postponed ? "New date to be announced · " + VC_CUP_KICKOFF.venue : `${VC_CUP_KICKOFF.time} · ${VC_CUP_KICKOFF.venue}`}
            </p>
            <p className="mt-0.5 text-sm text-white/80">
              {!VC_CUP_KICKOFF.postponed && <WindowCountdown target={VC_CUP_KICKOFF.iso} serverNow={now} verb="Kicks off" />}
            </p>
          </div>
        )}
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-bold tracking-wide text-white/60 uppercase">Who can enter</dt>
            <dd className="font-semibold">{facultyOnly ? "Faculty teams only" : w.eligible_kinds.map((k) => KIND_LABEL[k]).join(", ")}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold tracking-wide text-white/60 uppercase">Registration</dt>
            <dd className="font-semibold">
              {w.phase === "soon" ? (
                <>
                  Opens {formatWatDateTime(w.opens_at)} WAT · <WindowCountdown target={w.opens_at} serverNow={now} verb="Opens" />
                </>
              ) : w.phase === "open" ? (
                w.closes_at ? (
                  <>
                    Closes {formatWatDateTime(w.closes_at)} WAT · <WindowCountdown target={w.closes_at} serverNow={now} verb="Closes" />
                  </>
                ) : (
                  "Open · closing date to be announced"
                )
              ) : (
                "Closed"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold tracking-wide text-white/60 uppercase">Squad size</dt>
            <dd className="font-semibold">
              {w.min_squad && w.max_squad ? `${w.min_squad}–${w.max_squad} players` : w.max_squad ? `Up to ${w.max_squad} players` : "To be announced"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold tracking-wide text-white/60 uppercase">Rules</dt>
            <dd className="font-semibold">{w.has_rules ? "Published" : "Awaiting publication"}</dd>
          </div>
        </dl>
        {isVcCup && <VcCupWhatsAppInvite compact />}
        <div className="mt-5 grid gap-2 sm:flex">
          {w.phase === "open" && (
            <Link href={`/register/${w.slug}/apply`} className={`${btn} bg-accent-500 text-ink hover:bg-accent-400`}>
              Register your faculty team
            </Link>
          )}
          <Link href={`/register/${w.slug}`} className={`${btn} border border-white/30 text-white hover:bg-white/10`}>
            {w.has_rules ? "Rules & details" : "Details"}
          </Link>
        </div>
      </div>
    </li>
  );
}

