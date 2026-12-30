export type FixtureView = "upcoming" | "today" | "live" | "results" | "postponed" | "all";

/** Saved views of the fixture list. `status` is a key of STATUS_FILTERS. */
export const FIXTURE_VIEWS: Record<FixtureView, { label: string; from?: "today"; to?: "today"; status?: string; ascending: boolean; empty: string }> = {
  upcoming: { label: "Upcoming", from: "today", ascending: true, empty: "Nothing scheduled from today" },
  today: { label: "Today", from: "today", to: "today", ascending: true, empty: "No matches today" },
  live: { label: "Live", status: "live", ascending: true, empty: "No matches are live" },
  results: { label: "Results", status: "ft", ascending: false, empty: "No results yet" },
  postponed: { label: "Postponed", status: "postponed", ascending: false, empty: "No postponed matches" },
  all: { label: "All", ascending: false, empty: "No fixtures yet" },
};

const FROM_STATUS: Record<string, FixtureView> = { live: "live", ht: "live", ft: "results", postponed: "postponed", scheduled: "upcoming" };

/** The view to show. Addresses from before the redesign (?when=, ?status=, ?competition=) keep working. */
export function fixtureView(sp: Record<string, string | undefined>): FixtureView {
  if (sp.view && Object.hasOwn(FIXTURE_VIEWS, sp.view)) return sp.view as FixtureView;
  if (sp.when === "today") return "today";
  if (sp.when === "upcoming") return "upcoming";
  if (sp.when === "all") return "all";
  if (sp.status) return FROM_STATUS[sp.status] ?? "all";
  if (sp.operator === "no-primary") return "upcoming";
  return sp.competition || sp.team || sp.venue || sp.operator || sp.date || sp.q ? "all" : "upcoming";
}
