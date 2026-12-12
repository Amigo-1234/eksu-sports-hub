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
  /** Header colours (CSS colours): background gradient and the accent. */
  theme: { from: string; via: string; to: string; accent: string };
}

export const ENS_UNITY_CUP_ID = "e2db92fc-1258-4180-83ae-20b5e79ec136";

export const COMPETITION_BRANDS: Record<string, CompetitionBrand> = {
  [ENS_UNITY_CUP_ID]: {
    alias: "ens-unity-cup-2026",
    tagline: "Fixtures, results and teams · EKSU Pitch",
    organiser: "ENS Unity Cup organising committee",
    formatPending: true,
    seoTitle: "ENS Unity Cup 2026: Fixtures, Results & Teams",
    seoDescription:
      "Follow ENS Unity Cup 2026 on EKSU Sports Hub: fixtures, kick-off times, results, teams and live match updates from EKSU Pitch.",
    theme: { from: "#0B1B4D", via: "#1D3FA8", to: "#0B1B4D", accent: "#F2C230" },
  },
};

export const brandFor = (competitionId: string | undefined): CompetitionBrand | undefined =>
  competitionId ? COMPETITION_BRANDS[competitionId] : undefined;

/** Competition id for a short alias path, e.g. "ens-unity-cup-2026". */
export const competitionIdForAlias = (alias: string): string | undefined =>
  Object.entries(COMPETITION_BRANDS).find(([, b]) => b.alias === alias)?.[0];
