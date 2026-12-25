import type { Metadata } from "next";
import { matchListCanonical, MatchListPage } from "@/components/match/MatchListPage";
import { pageParam } from "@/lib/paging";

export async function generateMetadata({ searchParams }: PageProps<"/fixtures">): Promise<Metadata> {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  return {
    title: page > 1 ? `Fixtures — page ${page}` : "Fixtures",
    description: "Upcoming EKSU football fixtures: dates, kick-off times and venues for every Ekiti State University league, cup and friendly.",
    alternates: { canonical: matchListCanonical("upcoming", sp) },
  };
}

export default async function FixturesPage({ searchParams }: PageProps<"/fixtures">) {
  return <MatchListPage scope="upcoming" sp={await searchParams} />;
}
