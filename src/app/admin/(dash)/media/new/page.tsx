import type { Metadata } from "next";
import { PostComposer } from "@/components/admin/PostComposer";
import { PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/permissions";
import { deskContext } from "@/lib/media/desk-data";

export const metadata: Metadata = { title: "Create media post" };

export default async function NewPost({ searchParams }: PageProps<"/admin/media/new">) {
  const admin = await requireAdmin();
  const ctx = await deskContext();
  // "Prepare matchday content" opens this form with its match chosen.
  const wanted = (await searchParams).match;
  const match = ctx.matches.find((m) => m.id === wanted);
  return (
    <>
      <PageTitle back={{ href: "/admin/media", label: "Media Centre" }} title="Create post" description="Goes live as soon as you publish. No review needed." />
      <PostComposer ctx={ctx} userId={admin.id} match={match} />
      {typeof wanted === "string" && !match && <p className="mt-3 text-sm text-ink-muted">That match is not in the list below, so choose the competition yourself.</p>}
    </>
  );
}
