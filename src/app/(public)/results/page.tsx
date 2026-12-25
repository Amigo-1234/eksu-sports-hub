import type { Metadata } from "next";
import { matchListCanonical, MatchListPage } from "@/components/match/MatchListPage";
import { pageParam } from "@/lib/paging";

export async function generateMetadata({ searchParams }: PageProps<"/results">): Promise<Metadata> {
  const sp = await searchParams;
  const page = pageParam(sp.page);
  return {
    title: page > 1 ? `Results — page ${page}` : "Results",
    description: "Latest EKSU football results and scores from every Ekiti State University league, cup and friendly.",
    alternates: { canonical: matchListCanonical("results", sp) },
  };
}

export default async function ResultsPage({ searchParams }: PageProps<"/results">) {
  return <MatchListPage scope="results" sp={await searchParams} />;
}
