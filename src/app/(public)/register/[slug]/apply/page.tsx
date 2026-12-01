import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TeamApplicationWizard } from "@/components/registration/TeamApplicationWizard";
import { PageHeader } from "@/components/ui/PageHeader";
import { competitionTitle, isFacultyOnly } from "@/lib/registration/application-types";
import { getApplicationWindow } from "@/lib/registration/applications";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Register team", robots: { index: false } };

export default async function ApplyPage({ params }: PageProps<"/register/[slug]/apply">) {
  const { slug } = await params;
  const w = await getApplicationWindow(slug);
  if (!w || w.phase !== "open") redirect(w ? `/register/${slug}` : "/register");
  return (
    <>
      <PageHeader title={isFacultyOnly(w) ? "Register faculty team" : "Register team"} subtitle={`${competitionTitle(w.competition)} · ${w.season.name}`} />
      <p className="text-xs text-ink-muted">
        Privacy: details are used only by the EKSU Sports Directorate to review this application. Matriculation numbers and phone numbers are never published.
      </p>
      <div className="mx-auto max-w-xl">
        <TeamApplicationWizard w={w} />
      </div>
    </>
  );
}
