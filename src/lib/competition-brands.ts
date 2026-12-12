/**
 * Visual identity and search copy for competitions run by outside organisers,
 * keyed by competition id. A competition without an entry uses the standard look.
 */
export interface CompetitionBrand {
  /** Short, shareable path that redirects to the competition page (no leading slash). */
  alias: string;
  /** One line under the competition name. */
  tagline: string;
  /** Who runs it, shown in the overview. */
  organiser: string;
  /**
   * The organisers have not confirmed the format: no table, no bracket, no
   * "League"/"Knockout" label, whatever the format stored for the competition.
   */
  formatPending: boolean;
  seoTitle: string;
  seoDescription: string;
  /** Shown under the tables while the points / tiebreak / qualification rules are unconfirmed. */
  tableNote?: string;
  /** Pairings the organisers announced without a date, time or venue: listed, never scheduled. */
  pendingFixtures?: { group: string; home: string; away: string }[];
  /** Header colours (CSS colours): background gradient and the accent. */
  theme: { from: string; via: string; to: string; accent: string };
}

export const ENS_UNITY_CUP_ID = "e2db92fc-1258-4180-83ae-20b5e79ec136";

export const COMPETITION_BRANDS: Record<string, CompetitionBrand> = {
  [ENS_UNITY_CUP_ID]: {
    alias: "ens-unity-cup-2026",
    tagline: "Irepodun/Ifelodun, Ekiti State · Group stage · Fixtures, results and tables",
    organiser: "ENS Unity Cup organising committee",
    formatPending: false,
    seoTitle: "ENS Unity Cup 2026, Irepodun/Ifelodun, Ekiti State: Tables & Results",
    seoDescription:
      "ENS Unity Cup 2026, Irepodun/Ifelodun, Ekiti State: Group A and B tables, fixtures, results, teams and live scores on EKSU Sports Hub.",
    tableNote:
      "Provisional: 3 points for a win, 1 for a draw. Tiebreakers and qualification rules are still to be confirmed by the organisers. Only completed ENS Unity Cup matches count.",
    pendingFixtures: [{ group: "Group B", home: "Igede FC", away: "De-Light Football Academy" }],
    theme: { from: "#0B1B4D", via: "#1D3FA8", to: "#0B1B4D", accent: "#F2C230" },
  },
};

export const brandFor = (competitionId: string | undefined): CompetitionBrand | undefined =>
  competitionId ? COMPETITION_BRANDS[competitionId] : undefined;

/** Competition id for a short alias path, e.g. "ens-unity-cup-2026". */
export const competitionIdForAlias = (alias: string): string | undefined =>
  Object.entries(COMPETITION_BRANDS).find(([, b]) => b.alias === alias)?.[0];
