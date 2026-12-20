import Link from "next/link";
import { WindowCountdown } from "@/components/registration/WindowCountdown";
import { VcCupWhatsAppInvite } from "@/components/registration/VcCupWhatsAppInvite";
import { PageHeader } from "@/components/ui/PageHeader";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";
import { VC_CUP_KICKOFF } from "@/lib/registration/vc-cup";
import { competitionTitle, isFacultyOnly, KIND_LABEL, type TeamApplicationWindow } from "@/lib/registration/application-types";

const btn = "inline-flex h-12 items-center justify-center rounded-lg px-5 text-sm font-bold";

/** Public overview of a competition application window: dates, eligibility, rules, approved teams. */
export function ApplicationOverview({ w }: { w: TeamApplicationWindow }) {
  const now = serverNow();
  const isVcCup = /vc cup/i.test(w.competition.short_name);
  const notice =
    w.phase === "open"
      ? { tone: "border-win/40 bg-win/10", text: "Registration is open." }
      : w.phase === "soon"
        ? { tone: "border-accent-300 bg-accent-100", text: "Registration has not opened yet." }
        : { tone: "border-line-strong bg-subtle", text: "Registration is closed." };
  const squad =
    w.min_squad && w.max_squad
      ? `${w.min_squad}–${w.max_squad} players`
      : w.max_squad
        ? `Up to ${w.max_squad} players`
        : w.min_squad
          ? `At least ${w.min_squad} players`
          : "To be confirmed by the Sports Directorate";
  return (
    <>
      <PageHeader title={competitionTitle(w.competition)} subtitle={`${w.season.name} · ${isFacultyOnly(w) ? "Faculty team registration" : "Team registration"}`} />
      <div className="space-y-4">
        {isVcCup && (
          // eslint-disable-next-line @next/next/no-img-element -- static poster
          <img src="/vc-cup-poster.jpg" alt="VC Cup: EKSU Inter-Faculty Football Championship poster (Students' Union, EKSU)" width={1000} height={1333} className="mx-auto h-auto w-full max-w-md rounded-card" />
        )}
        {isVcCup && (
          <section aria-label="Kick-off" className="rounded-card border border-accent-300 bg-accent-100 px-4 py-3">
            <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">Tournament kick-off</p>
            <p className="mt-0.5 font-display text-xl leading-tight font-extrabold uppercase">{VC_CUP_KICKOFF.postponed ? "Postponed" : VC_CUP_KICKOFF.date}</p>
            <p className="text-sm font-semibold">
              {VC_CUP_KICKOFF.postponed ? "New date to be announced · " + VC_CUP_KICKOFF.venue : `${VC_CUP_KICKOFF.time} · ${VC_CUP_KICKOFF.venue}`}
            </p>
            <p className="mt-0.5 text-sm">
              {!VC_CUP_KICKOFF.postponed && <WindowCountdown target={VC_CUP_KICKOFF.iso} serverNow={now} verb="Kicks off" />}
            </p>
          </section>
        )}
        {isVcCup && <VcCupWhatsAppInvite />}
        <div className={`rounded-card border px-4 py-3 text-sm ${notice.tone}`}>
          <p className="font-bold">{notice.text}</p>
          {w.phase === "soon" && (
            <p className="mt-0.5">
              Opens {formatWatDateTime(w.opens_at)} WAT · <WindowCountdown target={w.opens_at} serverNow={now} verb="Opens" />
            </p>
          )}
          {w.phase === "open" && w.closes_at && (
            <p className="mt-0.5">
              Closes {formatWatDateTime(w.closes_at)} WAT · <WindowCountdown target={w.closes_at} serverNow={now} verb="Closes" />
            </p>
          )}
        </div>

        <section className="rounded-card border border-line bg-surface p-4">
          <h2 className="font-display text-lg font-extrabold uppercase">Who can register</h2>
          <dl className="mt-2 divide-y divide-line text-sm">
            {(
              [
                ["Open to", isFacultyOnly(w) ? "Faculty teams only (one team represents each faculty; departments do not enter separately)" : w.eligible_kinds.map((k) => KIND_LABEL[k]).join(", ")],
                ["New teams", w.allow_new_teams ? "Accepted (approved by the Sports Directorate first)" : "Not accepted: existing teams only"],
                ["Squad size", squad],
                ...(w.fee_note ? [["Fees", w.fee_note]] : []),
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 py-1.5">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {w.instructions && <p className="mt-3 text-sm whitespace-pre-line">{w.instructions}</p>}
          <h3 className="mt-4 text-sm font-bold">You will need</h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-muted">
            <li>A team representative&apos;s name and phone number</li>
            <li>Each player&apos;s full name, matriculation number, faculty, department, jersey number and position</li>
            {isFacultyOnly(w) && <li>Every player must be a student of the faculty the team represents</li>}
            <li>Your captain</li>
          </ul>
        </section>

        <section id="rules" className="rounded-card border border-line bg-surface p-4">
          <h2 className="font-display text-lg font-extrabold uppercase">Competition rules</h2>
          {w.rules ? (
            <>
              <p className="mt-1 text-xs text-ink-faint">
                Version {w.rules.version} · published {formatWatDateTime(w.rules.published_at)} WAT
              </p>
              <div className="mt-2 max-h-[60vh] overflow-y-auto text-[15px] leading-relaxed whitespace-pre-line">{w.rules.body}</div>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-muted">Official competition rules awaiting publication.</p>
          )}
        </section>

        {w.show_participants && w.participants.length > 0 && (
          <section className="rounded-card border border-line bg-surface p-4">
            <h2 className="font-display text-lg font-extrabold uppercase">Approved teams ({w.participants.length})</h2>
            <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              {w.participants.map((t) => (
                <li key={t.id} className="font-semibold">
                  {t.name}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid gap-2 sm:flex">
          {w.phase === "open" && (
            <Link href={`/register/${w.slug}/apply`} className={`${btn} bg-brand-700 text-white hover:bg-brand-800`}>
              {isFacultyOnly(w) ? "Register your faculty team" : "Register team"}
            </Link>
          )}
          <Link href="/register/status" className={`${btn} border border-line-strong hover:bg-subtle`}>
            Check registration status
          </Link>
        </div>
      </div>
    </>
  );
}
