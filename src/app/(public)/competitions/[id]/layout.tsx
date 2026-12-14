import { notFound } from "next/navigation";
import { CompetitionBadge, competitionMeta } from "@/components/competition/CompetitionLinkList";
import { BackLink } from "@/components/ui/BackLink";
import { LinkTabs } from "@/components/ui/LinkTabs";
import { SeasonProgress } from "@/components/competition/SeasonProgress";
import { getCompetition, getMatches, getNow } from "@/lib/data";
import { brandFor, VC_CUP_2026_2027_ID } from "@/lib/competition-brands";
import { VcCupHero } from "@/components/competition/vc-cup/VcCupHero";

export default async function CompetitionLayout({ children, params }: LayoutProps<"/competitions/[id]">) {
  const { id } = await params;
  const competition = await getCompetition(id);
  if (!competition) notFound();

  const base = `/competitions/${competition.id}`;
  const brand = brandFor(competition.id);
  const ranked = competition.format === "league" && !brand?.formatPending;
  const all = await getMatches({ competitionId: competition.id }).catch(() => []);
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/fans`, label: "Fan Zone" },
    { href: `${base}/fixtures`, label: "Fixtures" },
    { href: `${base}/results`, label: "Results" },
    ...(ranked ? [{ href: `${base}/table`, label: competition.hasGroups ? "Tables" : "Table" }] : []),
    // Top scorers: every league, plus special-rules competitions.
    ...(ranked || competition.regulations ? [{ href: `${base}/scorers`, label: "Stats" }] : []),
    { href: `${base}/teams`, label: "Teams" },
    { href: `${base}/news`, label: "News" },
    // Special-rules competitions only: their official Rules & Regulations.
    ...(competition.regulations ? [{ href: `${base}/rules`, label: "Rules" }] : []),
  ];

  const isVcCup = competition.id === VC_CUP_2026_2027_ID;
  const finished = all.filter((m) => m.status === "FULL_TIME");
  const now = isVcCup ? await getNow() : 0;

  return (
    <>
      <div className="pt-2 sm:pt-4">
        <BackLink fallbackHref="/competitions" label="Competitions" />
      </div>
      {isVcCup ? (
        <VcCupHero
          subtitle={competition.name}
          teams={competition.teamIds.length}
          played={finished.length}
          goals={finished.reduce((n, m) => n + (m.score ? m.score.home + m.score.away : 0), 0)}
          now={now}
        />
      ) : brand ? (
        <div
          className="relative mb-3 overflow-hidden rounded-card px-4 py-4 text-white shadow-card sm:px-5 sm:py-5"
          style={{
            background: `linear-gradient(120deg, ${brand.theme.from} 0%, ${brand.theme.via} 55%, ${brand.theme.to} 100%)`,
            boxShadow: `inset 0 0 0 1.5px ${brand.theme.accent}`,
          }}
        >
          <div className="flex items-center gap-3">
            <CompetitionBadge competition={competition} size={48} />
            <div className="min-w-0">
              <h1
                className="font-display text-[24px] leading-[1.05] font-extrabold tracking-[0.01em] uppercase sm:text-[32px]"
                style={{ textShadow: "0 2px 0 rgba(0,0,0,.25)" }}
              >
                {competition.name}
              </h1>
              <p className="mt-1 text-[13px] font-semibold" style={{ color: brand.theme.accent }}>
                {brand.tagline}
              </p>
              <p className="mt-0.5 text-[12px] text-white/70">{competitionMeta(competition)}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 pb-3">
          <CompetitionBadge competition={competition} size={44} />
          <div className="min-w-0">
            <h1 className="font-display text-[22px] leading-[1.05] font-extrabold tracking-[0.01em] uppercase sm:text-[28px]">
              {competition.name}
            </h1>
            <p className="mt-1 text-[13px] text-ink-muted">{competitionMeta(competition)}</p>
            <SeasonProgress matches={all} />
          </div>
        </div>
      )}
      <LinkTabs label="Competition sections" tabs={tabs} />
      <div className="pt-3 sm:pt-4">{children}</div>
    </>
  );
}
