import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { PollFacultyFill } from "@/components/admin/PollFacultyFill";
import { Badge, btn, Card, Empty, Field, inputCls, PageTitle, selectCls } from "@/components/admin/ui";
import { closeFanPoll, createFanPoll } from "@/lib/admin/actions/fan-zone";
import { listCompetitionOptions } from "@/lib/admin/data/competitions";
import { adminDb } from "@/lib/admin/data/db";
import { listFaculties } from "@/lib/admin/data/reference";
import { formatWatDateTime } from "@/lib/admin/time";
import { percentages, type FanPoll } from "@/lib/fan/league";

export const metadata: Metadata = { title: "Fan league" };

interface Overview {
  polls: FanPoll[];
  supporters: { name: string; fans: number }[];
  predictions: { total: number; fans: number; last_7_days: number };
}

/** Polls, faculty supporters and prediction participation. Admins cannot edit predictions, votes or points. */
export default async function FanLeagueAdmin() {
  const { db } = await adminDb();
  const [res, competitions, faculties] = await Promise.all([db.rpc("admin_fan_overview"), listCompetitionOptions(), listFaculties()]);
  const data = res.error ? null : (res.data as Overview);

  return (
    <>
      <PageTitle
        title="Fan league"
        back={{ href: "/admin/fan-zone", label: "Fan Zone" }}
        description="Fan polls, faculty supporters and Prediction League participation. Points come only from official full-time results; nobody can edit predictions, votes or points."
      />
      {!data ? (
        <Card>
          <Empty title="Not available yet — the fan league database update has not been applied." />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-6">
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
          <div className="min-w-0 space-y-6">
            <Card title="Prediction League">
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  ["Predictions", data.predictions.total],
                  ["Fans predicting", data.predictions.fans],
                  ["Last 7 days", data.predictions.last_7_days],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-subtle p-3">
                    <dt className="text-xs text-ink-muted">{l}</dt>
                    <dd className="font-display text-2xl font-extrabold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm">
                <Link href="/predictions" className="font-bold text-brand-700 hover:underline">
                  Open the public Prediction League →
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
    </>
  );
}
