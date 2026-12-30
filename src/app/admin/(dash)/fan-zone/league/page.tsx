import { GoArrow } from "@/components/ui/GoArrow";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { PollFacultyFill } from "@/components/admin/PollFacultyFill";
import { Badge, btn, Card, Empty, Field, inputCls, PageTitle, selectCls } from "@/components/admin/ui";
import { closeFanPoll, createFanPoll, renameFan, setPredictionsPaused } from "@/lib/admin/actions/fan-zone";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { adminDb } from "@/lib/admin/data/db";
import { listFaculties } from "@/lib/admin/data/reference";
import { formatWatDateTime } from "@/lib/admin/time";
import { percentages, type FanPoll } from "@/lib/fan/league";
import { FAN_TABS } from "@/components/admin/nav";
import { Tabs } from "@/components/admin/Tabs";

export const metadata: Metadata = { title: "Fan league" };

interface Overview {
  polls: FanPoll[];
  supporters: { name: string; fans: number }[];
  predictions: { total: number; fans: number; last_7_days: number };
}
interface Moderation {
  competitions: { id: string; name: string; paused: boolean; predictions: number }[];
  fans: { device_id: string; name: string; since: string; predictions: number }[];
  duplicate_names: { name: string; devices: number }[];
  late_predictions: number;
  busiest_hour: { name: string; n: number }[];
  audit: { at: string; action: string; actor: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }[];
}

const AUDIT_LABEL: Record<string, string> = {
  FAN_PREDICTIONS_PAUSED: "Paused predictions",
  FAN_PREDICTIONS_RESUMED: "Resumed predictions",
  FAN_NAME_CHANGED: "Changed a fan's name",
  FAN_POLL_CREATED: "Created a poll",
  FAN_POLL_CLOSED: "Closed a poll",
};

/** Polls, faculty supporters and prediction participation. Admins cannot edit predictions, votes or points. */
export default async function FanLeagueAdmin({ searchParams }: PageProps<"/admin/fan-zone/league">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 40) : "";
  const { db } = await adminDb();
  const [res, modRes, competitions, faculties] = await Promise.all([
    db.rpc("admin_fan_overview"),
    db.rpc("admin_fan_moderation", { p_query: q || null }),
    listCompetitionOptions(),
    listFaculties(),
  ]);
  const data = res.error ? null : (res.data as Overview);
  const mod = modRes.error ? null : (modRes.data as Moderation);

  return (
    <>
      <PageTitle
        title="Fan league"
        back={{ href: "/admin/fan-zone", label: "Fan Zone" }}
        description="Fan polls, faculty supporters and Prediction League participation. Points come only from official full-time results; nobody can edit predictions, votes or points."
      />
      <Tabs label="Pages" current="/admin/fan-zone/league" items={FAN_TABS} />
      {!data ? (
        <Card>
          <Empty title="Not available yet — the fan league database update has not been applied." />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-4">
            <Card title="New poll" description="Opinion only — kept separate from predictions and results. One vote per fan; votes are final.">
              <ActionForm action={createFanPoll} resetOnSuccess className="grid gap-4">
                <Field label="Question">
                  <input name="question" required minLength={5} maxLength={140} placeholder="Which faculty will win the VC Cup?" className={inputCls} />
                </Field>
                <Field label="Answers" hint="One per line, 2–16 answers.">
                  <textarea id="poll-options" name="options" rows={6} className={`${inputCls} h-auto py-2`} placeholder={"Engineering\nScience\nLaw"} />
                </Field>
                <PollFacultyFill target="poll-options" faculties={faculties.map((f) => f.name)} />
                <Field label="Show on" hint="A competition's Fan Zone (and the Prediction League), or everywhere.">
                  <select name="competition_id" className={selectCls} defaultValue="">
                    <option value="">Everywhere</option>
                    {competitions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Submit className={btn.primary}>Publish poll</Submit>
              </ActionForm>
            </Card>

            <Card title="Polls">
              {data.polls.length === 0 ? (
                <Empty title="No polls yet" />
              ) : (
                <ul className="divide-y divide-line">
                  {data.polls.map((p) => {
                    const pct = percentages(p.options.map((o) => o.votes));
                    return (
                      <li key={p.id} className="py-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block font-bold">{p.question}</span>
                            <span className="text-xs text-ink-muted">
                              {formatWatDateTime(p.created_at)} · {p.total} votes
                            </span>
                          </span>
                          {p.status === "OPEN" ? (
                            <ConfirmAction action={closeFanPoll} hidden={{ poll_id: p.id }} trigger="Close poll" triggerClass={btn.small} title="Close this poll?" body="Fans can no longer vote. Results stay visible for 30 days." confirmLabel="Close poll" />
                          ) : (
                            <Badge tone="muted">Closed</Badge>
                          )}
                        </div>
                        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                          {p.options.map((o, i) => (
                            <li key={o.id} className="flex justify-between gap-2 rounded bg-subtle px-2 py-1">
                              <span className="truncate">{o.label}</span>
                              <span className="font-bold tabular-nums">
                                {o.votes} · {pct[i]}%
                              </span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
          <div className="min-w-0 space-y-4">
            <Card title="Prediction League">
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  ["Predictions", data.predictions.total],
                  ["Fans predicting", data.predictions.fans],
                  ["Last 7 days", data.predictions.last_7_days],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-subtle p-3">
                    <dt className="text-xs text-ink-muted">{l}</dt>
                    <dd className="font-display text-2xl font-bold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm">
                <Link href="/predictions" className="font-bold text-brand-fg hover:underline">
                  Open the public Prediction League<GoArrow />
                </Link>
              </p>
            </Card>
            <Card title="Faculty supporters" description="Fans who chose a faculty to support (not players or students on record).">
              {data.supporters.length === 0 ? (
                <Empty title="No supporters yet" />
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {data.supporters.map((s) => (
                    <li key={s.name} className="flex justify-between py-1.5">
                      <span>{s.name}</span>
                      <span className="font-bold tabular-nums">{s.fans}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {mod && (
        <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-4">
            <Card title="Prediction controls" description="Pause stops new and changed predictions for a competition. Saved picks and points are kept; every change is logged.">
              {mod.competitions.length === 0 ? (
                <Empty title="No public competitions yet" />
              ) : (
                <ul className="divide-y divide-line">
                  {mod.competitions.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span className="min-w-0">
                        <span className="block font-bold">{c.name}</span>
                        <span className="text-xs text-ink-muted">{c.predictions} predictions</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {c.paused ? <Badge tone="warn">Paused</Badge> : <Badge tone="ok">Open</Badge>}
                        <ConfirmAction
                          action={setPredictionsPaused}
                          hidden={{ competition_id: c.id, op: c.paused ? "resume" : "pause" }}
                          trigger={c.paused ? "Resume" : "Pause"}
                          triggerClass={btn.small}
                          title={c.paused ? `Resume predictions for ${c.name}?` : `Pause predictions for ${c.name}?`}
                          body={c.paused ? "Fans can predict open matches again." : "Fans can't make or change predictions until you resume. Nothing already saved is changed."}
                          confirmLabel={c.paused ? "Resume" : "Pause"}
                          tone={c.paused ? "primary" : "danger"}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Fan names" description="Rename an offensive or misleading display name. Their predictions and points don't change, and the change is logged.">
              <form className="mb-3 flex gap-2" role="search">
                <input name="q" defaultValue={q} placeholder="Search a name" className={inputCls} aria-label="Search fans by name" />
                <button className={btn.secondary}>Search</button>
              </form>
              {mod.fans.length === 0 ? (
                <Empty title={q ? "No fan with that name" : "No fans have predicted yet"} />
              ) : (
                <ul className="divide-y divide-line">
                  {mod.fans.map((f) => (
                    <li key={f.device_id} className="py-2">
                      <ActionForm action={renameFan} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="device_id" value={f.device_id} />
                        <input name="name" defaultValue={f.name} required maxLength={40} className={`${inputCls} min-w-0 flex-1`} aria-label={`Display name for ${f.name}`} />
                        <span className="w-24 text-right text-xs text-ink-muted tabular-nums">{f.predictions} picks</span>
                        <Submit className={btn.small}>Rename</Submit>
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="min-w-0 space-y-4">
            <Card title="Checks" description="Things worth a look. Nothing here changes points automatically.">
              <ul className="space-y-3 text-sm">
                <li>
                  <span className="font-bold">Same name on several phones</span>
                  {mod.duplicate_names.length === 0 ? (
                    <span className="block text-ink-muted">None</span>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {mod.duplicate_names.map((d) => (
                        <li key={d.name} className="flex justify-between rounded bg-subtle px-2 py-1">
                          <span className="truncate">{d.name}</span>
                          <span className="font-bold tabular-nums">{d.devices} phones</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
                <li>
                  <span className="font-bold">Saved after the listed kick-off</span>
                  <span className="block text-ink-muted">
                    {mod.late_predictions === 0
                      ? "None"
                      : `${mod.late_predictions} — usually because a kick-off time was moved earlier after fans had predicted.`}
                  </span>
                </li>
                <li>
                  <span className="font-bold">15+ picks in the last hour</span>
                  {mod.busiest_hour.length === 0 ? (
                    <span className="block text-ink-muted">None</span>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {mod.busiest_hour.map((b) => (
                        <li key={b.name} className="flex justify-between rounded bg-subtle px-2 py-1">
                          <span className="truncate">{b.name}</span>
                          <span className="font-bold tabular-nums">{b.n}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              </ul>
            </Card>

            <Card title="Fan league log" description="Every admin change to polls, pauses and names.">
              {mod.audit.length === 0 ? (
                <Empty title="No changes yet" />
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {mod.audit.map((a, i) => (
                    <li key={i} className="py-2">
                      <span className="block font-bold">
                        {AUDIT_LABEL[a.action] ?? a.action}
                        {a.action === "FAN_NAME_CHANGED" && a.before && a.after ? `: ${String(a.before.display_name)} → ${String(a.after.display_name)}` : ""}
                      </span>
                      <span className="text-xs text-ink-muted">
                        {a.actor} · {formatWatDateTime(a.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
