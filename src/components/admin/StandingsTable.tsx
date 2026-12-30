import type { StandingRow } from "@/lib/admin/types";
import { TableWrap, td, th } from "./ui";

/** Read-only: the database computes standings from full-time results. */
export function StandingsTable({ rows, label }: { rows: StandingRow[]; label: string }) {
  return (
    <TableWrap label={label}>
      <table className="w-full min-w-[34rem] tabular-nums">
        <thead>
          <tr className="border-b border-line">
            <th className={th} scope="col">
              <abbr title="Rank">#</abbr>
            </th>
            <th className={th} scope="col">Team</th>
            {[
              ["P", "Played"],
              ["W", "Won"],
              ["D", "Drawn"],
              ["L", "Lost"],
              ["GF", "Goals for"],
              ["GA", "Goals against"],
              ["GD", "Goal difference"],
              ["Pts", "Points"],
            ].map(([a, full]) => (
              <th key={a} scope="col" className={`${th} text-right`}>
                <abbr title={full}>{a}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.team.id}>
              <td className={`${td} font-bold`}>{r.rank}</td>
              <th scope="row" className={`${td} text-left font-semibold`}>
                {r.team.name}
              </th>
              <td className={`${td} text-right`}>{r.played}</td>
              <td className={`${td} text-right`}>{r.wins}</td>
              <td className={`${td} text-right`}>{r.draws}</td>
              <td className={`${td} text-right`}>{r.losses}</td>
              <td className={`${td} text-right`}>{r.goals_for}</td>
              <td className={`${td} text-right`}>{r.goals_against}</td>
              <td className={`${td} text-right`}>{r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}</td>
              <td className={`${td} text-right font-bold`}>{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
