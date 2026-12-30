"use client";

import { ClipboardIcon, WandIcon } from "@/components/ui/icons";
import { useState } from "react";
import type { ReadPlayer } from "@/lib/ai/extract";
import { findRegisteredNames, importSquadList } from "@/lib/admin/actions/players";
import { parseSquadPaste, squadPasteIssues, type PastedPlayer, type SquadPosition } from "@/lib/admin/squad-paste";
import { ActionForm, Submit } from "./ActionForm";
import { PictureReader } from "./PictureReader";
import { btn, inputCls, selectCls } from "./ui";

const POS: { v: SquadPosition | ""; l: string }[] = [
  { v: "", l: "—" },
  { v: "GK", l: "GK" },
  { v: "DF", l: "DF" },
  { v: "MF", l: "MF" },
  { v: "FW", l: "FW" },
];
const POS_LABEL: Record<string, string> = { GK: "Goalkeepers", DF: "Defenders", MF: "Midfielders", FW: "Forwards", "": "Position not given" };

/**
 * "Paste a team list": paste anything (WhatsApp list, notes, spreadsheet),
 * get a tidy, ordered table to check and fix, then add everyone in one go.
 * A photo of a list (when `photos` is on) is read into the same table.
 */
export function SquadPaste({ squadId, teamId, seasonId, takenShirts, photos }: { squadId: string; teamId: string; seasonId: string; takenShirts: number[]; photos: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<PastedPlayer[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);

  const [unsure, setUnsure] = useState<string[]>([]);
  const [registered, setRegistered] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState<string | null>(null);

  /** Names already on the player register, shown as a possible duplicate. */
  function lookUp(players: PastedPlayer[]) {
    setRegistered({});
    findRegisteredNames(players.map((p) => p.name)).then(setRegistered, () => {});
  }
  function fromPhoto(d: { players: ReadPlayer[]; mock: boolean }) {
    if (!d.players.length) return setNote("No players could be read. Try a clearer or closer photo, or type the list.");
    // Unlike a pasted list, missing shirt numbers stay empty: a photo may simply have been misread.
    setRows(d.players.map(({ name, shirt, position, captain, matric }) => ({ name, shirt, position, captain, matric })));
    setUnsure(d.players.filter((p) => p.unsure).map((p) => p.name));
    setSkipped([]);
    setNote(d.mock ? "Mock mode: these are test rows, not your photo." : "Read from a photo: compare every row with the list.");
    lookUp(d.players);
  }
  const free = (used: Set<number>) => {
    for (let n = 1; n <= 99; n++) if (!used.has(n)) return n;
    return null;
  };
  function tidy() {
    const out = parseSquadPaste(text);
    // Fill missing shirt numbers with the next free ones (shown so they can be changed).
    const used = new Set([...takenShirts, ...out.players.map((p) => p.shirt).filter((n): n is number => n != null)]);
    const filled = out.players.map((p) => {
      if (p.shirt != null) return p;
      const n = free(used);
      if (n != null) used.add(n);
      return { ...p, shirt: n };
    });
    setRows(filled);
    setSkipped(out.skipped);
    setUnsure([]);
    setNote(null);
    lookUp(filled);
  }
  const set = (i: number, patch: Partial<PastedPlayer>) =>
    setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...patch } : patch.captain ? { ...x, captain: false } : x)));
  const known = (name: string) => {
    const teams = registered[name.trim().toLowerCase()];
    return teams ? `A player with this name is already registered${teams.length ? ` (${teams.join(", ")})` : ""}. Same person? Add them from the squad list instead.` : "";
  };
  const issues = rows ? squadPasteIssues(rows, takenShirts) : [];

  if (!open) {
    return (
      <button type="button" className={btn.secondary} onClick={() => setOpen(true)}>
        <ClipboardIcon size={16} className="-mt-0.5 mr-1.5 inline" />Paste a team list
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-extrabold">Paste a team list</h3>
          <p className="text-sm text-ink-muted">Paste it any way you got it: WhatsApp, notes or a spreadsheet. We sort it into positions and shirt numbers for you to check.</p>
        </div>
        <button type="button" className={btn.ghost} onClick={() => (setOpen(false), setRows(null), setText(""))}>
          Close
        </button>
      </div>

      {!rows ? (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            aria-label="Team list"
            className={`${inputCls} mt-3 h-auto py-2 font-mono text-sm`}
            placeholder={"GK: Emmanuel Johnson 1\nDefenders: Taiwo Adetunji 4, Desmond Ogungbemi (C) 5\n7. Ade Bola MF\nTunde Ojo #9 ST EKSU/21/1234"}
          />
          <div className="mt-3 flex flex-wrap items-start gap-2">
            <button type="button" className={btn.primary} disabled={!text.trim()} onClick={tidy}>
              <WandIcon size={16} className="-mt-0.5 mr-1.5 inline" />Tidy the list
            </button>
            {photos && <PictureReader<{ players: ReadPlayer[] }> kind="squad" label="Read a photo of a list" onRead={fromPhoto} />}
          </div>
          {note && <p role="status" className="mt-2 text-sm font-semibold text-warn">{note}</p>}
        </>
      ) : (
        <ActionForm action={importSquadList} onDone={(s) => s.ok && (setRows(null), setText(""), setOpen(false))}>
          <input type="hidden" name="squad_id" value={squadId} />
          <input type="hidden" name="team_id" value={teamId} />
          <input type="hidden" name="season_id" value={seasonId} />
          <input type="hidden" name="rows" value={JSON.stringify(rows)} />
          <p className="mt-3 text-sm font-semibold">
            {rows.length} player{rows.length === 1 ? "" : "s"} found. Check names, numbers and positions, then add them.
          </p>
          {note && <p role="status" className="mt-1 text-sm font-semibold text-warn">{note}</p>}
          <div className="mt-2 overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-subtle text-left text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-2 py-2 w-16">No.</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2 w-20">Pos.</th>
                  <th className="px-2 py-2 w-14 text-center">Capt.</th>
                  <th className="px-2 py-2 w-40">Matric (optional)</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <Row key={i} r={r} i={i} set={set} flag={[unsure.includes(r.name) ? "Hard to read: check this row." : "", known(r.name)].filter(Boolean).join(" ")} heading={i === 0 || (rows[i - 1].position ?? "") !== (r.position ?? "") ? POS_LABEL[r.position ?? ""] : null} remove={() => setRows(rows.filter((_, j) => j !== i))} />
                ))}
              </tbody>
            </table>
          </div>
          {skipped.length > 0 && <p className="mt-2 text-xs text-ink-muted">Ignored lines: {skipped.join(" · ")}</p>}
          <p className="mt-2 text-xs text-ink-muted">Players without a matric number get a stand-in (TBC-…) that you can replace on their player page.</p>
          {issues.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-sm font-semibold text-loss">
              {issues.slice(0, 5).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Submit className={btn.primary} pendingLabel="Adding players…" disabled={issues.length > 0 || rows.length === 0}>
              Add {rows.length} player{rows.length === 1 ? "" : "s"} to the squad
            </Submit>
            <button type="button" className={btn.secondary} onClick={() => setRows(null)}>
              ← Edit the pasted text
            </button>
          </div>
        </ActionForm>
      )}
    </div>
  );
}

function Row({ r, i, set, heading, remove, flag }: { flag: string; r: PastedPlayer; i: number; set: (i: number, p: Partial<PastedPlayer>) => void; heading: string | null; remove: () => void }) {
  const cell = "h-9 px-2 text-sm";
  return (
    <>
      {heading && (
        <tr>
          <td colSpan={6} className="bg-brand-50 px-2 py-1 text-xs font-extrabold tracking-wide text-brand-800 uppercase">
            {heading}
          </td>
        </tr>
      )}
      <tr className="border-t border-line">
        <td className="px-2 py-1">
          <input type="number" min={1} max={99} value={r.shirt ?? ""} aria-label={`Shirt number for ${r.name}`} onChange={(e) => set(i, { shirt: e.target.value ? Number(e.target.value) : null })} className={`${inputCls} ${cell} w-14 tabular-nums`} />
        </td>
        <td className="px-2 py-1">
          <input value={r.name} aria-label="Player name" maxLength={80} onChange={(e) => set(i, { name: e.target.value })} className={`${inputCls} ${cell}`} />
        </td>
        <td className="px-2 py-1">
          <select value={r.position ?? ""} aria-label={`Position for ${r.name}`} onChange={(e) => set(i, { position: (e.target.value || null) as SquadPosition | null })} className={`${selectCls} ${cell}`}>
            {POS.map((p) => (
              <option key={p.v} value={p.v}>
                {p.l}
              </option>
            ))}
          </select>
        </td>
        <td className="px-2 py-1 text-center">
          <input type="checkbox" checked={r.captain} aria-label={`${r.name} is captain`} onChange={(e) => set(i, { captain: e.target.checked })} className="size-4 accent-brand-700" />
        </td>
        <td className="px-2 py-1">
          <input value={r.matric ?? ""} aria-label={`Matric number for ${r.name}`} maxLength={40} onChange={(e) => set(i, { matric: e.target.value || null })} className={`${inputCls} ${cell} font-mono`} />
        </td>
        <td className="px-1 py-1 text-right">
          <button type="button" onClick={remove} aria-label={`Remove ${r.name}`} className="grid size-8 place-items-center rounded-md text-ink-muted hover:bg-subtle hover:text-loss">
            ✕
          </button>
        </td>
      </tr>
      {flag && (
        <tr>
          <td />
          <td colSpan={5} className="px-2 pb-2 text-xs font-semibold text-warn">
            {flag}
          </td>
        </tr>
      )}
    </>
  );
}
