"use client";

import dynamic from "next/dynamic";

const loading = () => <p className="py-10 text-center text-sm text-ink-muted">Loading the editor…</p>;

/** The designs and editor load only on the screens that use them. */
export const LazyMatchStudio = dynamic(() => import("./MatchStudio").then((m) => m.MatchStudio), { ssr: false, loading });
export const LazyCompetitionStudio = dynamic(() => import("./CompetitionStudio").then((m) => m.CompetitionStudio), { ssr: false, loading });
export const LazyRoundUpStudio = dynamic(() => import("./RoundUpStudio").then((m) => m.RoundUpStudio), { ssr: false, loading });
