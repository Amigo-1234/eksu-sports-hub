"use client";

import { useState } from "react";
import { freshMatchRecord } from "@/lib/admin/actions/graphics";
import type { MatchRecord } from "@/lib/graphics/server";
import { GraphicEditor } from "./GraphicEditor";
import { LineupEditor } from "./LineupEditor";
import { PotmEditor } from "./PotmEditor";
import { Choices } from "./StudioShell";

export type MatchKind = "match" | "home" | "away" | "potm";

/** Every graphic for one match: matchday or result, both starting line-ups and the fans' player of the match. */
export function MatchStudio({ initial, start = "match", refresh = freshMatchRecord }: { initial: MatchRecord; start?: MatchKind; refresh?: typeof freshMatchRecord }) {
  const [record, setRecord] = useState(initial);
  const [kind, setKind] = useState<MatchKind>(start);
  const again = async <K extends MatchKind>(part: K) => {
    const r = await refresh(record.match.id);
    return r.ok ? { ok: true as const, record: r.record[part] } : r;
  };
  const f = record.match.facts;
  return (
    <div className="space-y-6">
      <Choices<MatchKind>
        legend="What do you want to make?"
        value={kind}
        options={[
          { id: "match", label: f.status === "FULL_TIME" ? "Result" : "Matchday" },
          { id: "home", label: `${f.home} line-up` },
          { id: "away", label: `${f.away} line-up` },
          ...(f.status === "FULL_TIME" ? [{ id: "potm" as const, label: "Player of the match" }] : []),
        ]}
        onChange={setKind}
      />
      {kind === "match" ? (
        <GraphicEditor match={record.match} refresh={() => again("match")} onRecord={(match) => setRecord((r) => ({ ...r, match }))} />
      ) : kind === "potm" ? (
        <PotmEditor record={record.potm} refresh={() => again("potm")} onRecord={(potm) => setRecord((r) => ({ ...r, potm }))} />
      ) : (
        <LineupEditor key={kind} lineup={record[kind]} arrangements={record.arrangements} refresh={() => again(kind)} onRecord={(l) => setRecord((r) => ({ ...r, [kind]: l }))} />
      )}
    </div>
  );
}
