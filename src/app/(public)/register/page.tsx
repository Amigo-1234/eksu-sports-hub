import type { Metadata } from "next";
import Link from "next/link";
import { FeaturedCompetitionCard as FeaturedCard } from "@/components/registration/FeaturedCompetitionCard";
import { WindowCountdown } from "@/components/registration/WindowCountdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShirtIcon } from "@/components/ui/icons";
import { formatWatDateTime, serverNow } from "@/lib/admin/time";
import { competitionTitle, KIND_LABEL, type Phase, type PortalWindow } from "@/lib/registration/application-types";
import { getPortal } from "@/lib/registration/applications";
import { publicRegistrationEnabled } from "@/lib/registration/flag";

export const metadata: Metadata = {
  title: "Register for a competition",
  description: "Register your team for EKSU competitions, submit your squad and track your application.",
};
export const dynamic = "force-dynamic";

const PHASE: Record<Phase, [string, string]> = {
  open: ["Open", "border-win/40 bg-win/10 text-win"],
  soon: ["Coming soon", "border-accent-300 bg-accent-100 text-ink"],
  closed: ["Closed", "border-line-strong bg-subtle text-ink-muted"],
};

const btn = "inline-flex h-12 items-center justify-center rounded-lg px-5 text-sm font-bold";

function Card({ w, now }: { w: PortalWindow; now: number }) {
  if (w.application_mode) return <FeaturedCard w={w} now={now} />;
  const [label, tone] = PHASE[w.phase];
  // Legacy player/roster windows stay behind PUBLIC_REGISTRATION_ENABLED.
  const canApply = w.phase === "open" && (w.application_mode || publicRegistrationEnabled());
  const applyHref = w.application_mode ? `/register/${w.slug}/apply` : `/register/${w.slug}`;
  return (
    <li className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="h-1 bg-brand-700" aria-hidden="true" />
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide text-brand-fg uppercase">{w.season.name}</p>
            <h2 className="mt-0.5 font-display text-2xl leading-tight font-extrabold uppercase">
              <Link href={`/register/${w.slug}`} className="hover:underline">
                {competitionTitle(w.competition)}
              </Link>
            </h2>
          </div>
          <span className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold uppercase ${tone}`}>{label}</span>
        </div>
        <dl className="mt-3 space-y-1 text-sm">
          {w.phase === "soon" && (
            <div className="flex gap-2">
              <dt className="text-ink-muted">Opens</dt>
              <dd className="font-semibold">
                {formatWatDateTime(w.opens_at)} WAT · <WindowCountdown target={w.opens_at} serverNow={now} verb="Opens" />
              </dd>
            </div>
          )}
          {w.phase === "open" && (
            <div className="flex gap-2">
              <dt className="text-ink-muted">Closes</dt>
              <dd className="font-semibold">
                {w.closes_at ? (
                  <>
                    {formatWatDateTime(w.closes_at)} WAT · <WindowCountdown target={w.closes_at} serverNow={now} verb="Closes" />
                  </>
                ) : (
                  "Date to be announced"
                )}
              </dd>
            </div>
          )}
          {w.application_mode && (
            <div className="flex gap-2">
              <dt className="text-ink-muted">Open to</dt>
              <dd className="font-semibold">{w.eligible_kinds.map((k) => KIND_LABEL[k]).join(", ")}</dd>
            </div>
          )}
          <div className="flex gap-2">
            <dt className="text-ink-muted">Rules</dt>
            <dd className="font-semibold">{w.has_rules ? "Published" : "Awaiting publication"}</dd>
          </div>
        </dl>
        <div className="mt-4 grid gap-2 sm:flex">
          {canApply && (
            <Link href={applyHref} className={`${btn} bg-brand-700 text-white hover:bg-brand-800`}>
              Register team
            </Link>
          )}
          <Link href={`/register/${w.slug}`} className={`${btn} border border-line-strong hover:bg-subtle`}>
            {w.has_rules ? "Rules & details" : "Details"}
          </Link>
        </div>
      </div>
    </li>
  );
}

export default async function RegisterPage() {
  const windows = await getPortal();
  const now = serverNow();
  const order: Phase[] = ["open", "soon", "closed"];
  const sorted = [...windows].sort((a, b) => order.indexOf(a.phase) - order.indexOf(b.phase));
  return (
    <>
      <PageHeader title="Register for a competition" subtitle="Register your team, submit your squad and track your application." />
      <div className="space-y-4">
        {sorted.length === 0 ? (
          <EmptyState
            icon={<ShirtIcon size={18} />}
            title="No competition is open for registration yet"
            description="When the Sports Directorate opens registration for a competition, it will appear here with its dates and rules."
          />
        ) : (
          <ul className="space-y-3">
            {sorted.map((w) => (
              <Card key={w.id} w={w} now={now} />
            ))}
          </ul>
        )}
        <section className="rounded-card border border-line bg-surface p-4">
          <h2 className="font-display text-lg font-extrabold uppercase">Already applied?</h2>
          <p className="mt-1 text-sm text-ink-muted">Use your reference and the phone number on the application.</p>
          <Link href="/register/status" className={`${btn} mt-3 w-full bg-ink text-surface sm:w-auto`}>
            Check registration status
          </Link>
        </section>
        <p className="text-xs text-ink-faint">
          Every application is reviewed by the EKSU Sports Directorate. Nothing you submit is published until it is approved, and matriculation numbers are never
          shown on the website.
        </p>
      </div>
    </>
  );
}
