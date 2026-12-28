import type { Metadata } from "next";
import { FavouritesView } from "@/components/favourites/FavouritesView";
import { LiveScoresProvider } from "@/components/realtime/LiveScores";
import { DATA_SOURCE_KIND, getMatches, getNow, getRegisteredTeamIds, getTeams } from "@/lib/data";
import { buildPicker } from "@/lib/picker";
import { FreshPage } from "@/components/ui/FreshPage";

/* The same for everyone: served ready-made, rebuilt in the background (see the home page). */
export const dynamic = "force-static";
export const revalidate = 30;

export const metadata: Metadata = {
  title: "Favourites",
  description: "Your starred EKSU football matches, teams and players.",
  // Empty until a visitor stars something: nothing here for search results.
  robots: { index: false, follow: true },
  alternates: { canonical: "/favourites" },
};

export default async function FavouritesPage() {
  const now = await getNow();
  const [live, upcoming, results, teams, registered] = await Promise.all([
    getMatches({ scope: "live" }),
    getMatches({ scope: "upcoming" }),
    getMatches({ scope: "results" }),
    getTeams(),
    getRegisteredTeamIds().catch((): string[] => []),
  ]);
  return (
    <LiveScoresProvider enabled={DATA_SOURCE_KIND === "live"} renderedLiveIds={live.map((m) => m.id)}>
      <FreshPage renderedAt={now} />
      <FavouritesView {...buildPicker([...live, ...upcoming, ...results], teams, registered)} serverNow={now} />
    </LiveScoresProvider>
  );
}
