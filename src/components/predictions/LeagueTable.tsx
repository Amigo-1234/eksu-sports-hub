import { CrownIcon, FlameIcon, TrophyIcon } from "@/components/ui/icons";
import { avatarColor, initials, type LeagueBoard, type LeagueRow } from "@/lib/fan/league";

const PODIUM = [
  { place: 2, ring: "ring-[#c0c4cc]", bg: "bg-[#c0c4cc]", h: "h-16", order: "order-1" },
  { place: 1, ring: "ring-accent-400", bg: "bg-accent-400", h: "h-24", order: "order-2" },
  { place: 3, ring: "ring-[#d39a6a]", bg: "bg-[#d39a6a]", h: "h-12", order: "order-3" },
];

function Avatar({ name, size = 40, ring = "" }: { name: string; size?: number; ring?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-display font-extrabold text-white ring-2 ring-offset-2 ring-offset-surface ${ring || "ring-transparent"}`}
      style={{ width: size, height: size, background: avatarColor(name), fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

function Streak({ n }: { n?: number }) {
  if (!n || n < 2) return null;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-400/20 px-1.5 text-[11px] font-extrabold text-accent-700" title={`${n} correct in a row`}>
      <FlameIcon size={12} /> {n}
    </span>
  );
}

/** Podium (top 3) + ranked list; my row stays visible even outside the list. */
export function LeagueTable({ data, emptyAction }: { data: LeagueBoard; emptyAction?: React.ReactNode }) {
  const rows = data.rows;
  if (rows.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-line-strong bg-surface px-5 py-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-subtle text-brand-fg" aria-hidden="true">
          <TrophyIcon size={26} />
        </span>
        <p className="mt-2 font-display text-xl font-extrabold">The table is waiting for its first points</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">Points land here automatically when a match you predicted reaches full time. Get your picks in now and lead from day one.</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }
  const top = rows.filter((r) => r.rank <= 3).slice(0, 3);
  const showPodium = top.length === 3 && new Set(top.map((r) => r.rank)).size === 3;
  const list = showPodium ? rows.filter((r) => !top.includes(r)) : rows;
  const meInList = rows.some((r) => r.me);

  return (
    <div className="space-y-3">
      {showPodium && (
        <div className="grid grid-cols-3 items-end gap-2 rounded-card bg-gradient-to-b from-brand-50 to-surface px-2 pt-4" aria-label="Top three">
          {PODIUM.map((p) => {
            const r = top.find((x) => x.rank === p.place)!;
            return (
              <div key={p.place} className={`${p.order} flex min-w-0 flex-col items-center text-center motion-safe:animate-rise-in`} style={{ animationDelay: `${(3 - p.place) * 90}ms` }}>
                {p.place === 1 && (
                  <span className="mb-1 text-accent-700" aria-hidden="true">
                    <CrownIcon size={20} />
                  </span>
                )}
                <Avatar name={r.name} size={p.place === 1 ? 56 : 44} ring={p.ring} />
                <span className="mt-1.5 w-full truncate px-1 text-sm font-bold">
                  {r.name}
                  {r.me && <span className="ml-1 text-[10px] font-extrabold text-brand-fg uppercase">You</span>}
                </span>
                <span className="font-display text-lg leading-tight font-extrabold tabular-nums">{r.points} pts</span>
                <Streak n={r.streak} />
                <div className={`${p.h} ${p.bg} mt-2 grid w-full place-items-center rounded-t-lg font-display text-2xl font-extrabold text-ink/80`}>{p.place}</div>
              </div>
            );
          })}
        </div>
      )}

      {list.length > 0 && (
        <ol className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card" aria-label="Leaderboard">
          {list.map((r) => (
            <Row key={`${r.rank}-${r.name}`} r={r} />
          ))}
        </ol>
      )}
      {!meInList && data.me && (
        <div className="overflow-hidden rounded-card border-2 border-brand-500 bg-surface">
          <p className="bg-brand-50 px-4 py-1 text-[11px] font-extrabold tracking-wide text-brand-fg uppercase">Your position</p>
          <ol>
            <Row r={{ ...data.me, me: true }} />
          </ol>
        </div>
      )}
    </div>
  );
}

function Row({ r }: { r: LeagueRow }) {
  return (
    <li className={`flex items-center gap-3 px-4 py-2.5 ${r.me ? "bg-brand-50" : ""}`}>
      <span className="w-7 shrink-0 text-center font-display text-lg font-extrabold text-ink-muted tabular-nums">{r.rank}</span>
      <Avatar name={r.name} size={34} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-bold">{r.name}</span>
          {r.me && <span className="rounded bg-brand-700 px-1 text-[10px] font-bold text-white uppercase">You</span>}
          <Streak n={r.streak} />
        </span>
        <span className="block text-xs text-ink-faint">
          {r.played} played · {r.correct ?? 0} correct · {r.exact} exact
        </span>
      </span>
      <span className="text-right">
        <span className="block font-display text-xl leading-none font-extrabold tabular-nums">{r.points}</span>
        <span className="text-[10px] font-bold text-ink-faint uppercase">pts</span>
      </span>
    </li>
  );
}
