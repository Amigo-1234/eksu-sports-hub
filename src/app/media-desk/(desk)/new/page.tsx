import type { Metadata } from "next";
import { MediaEditor } from "@/components/media/MediaEditor";
import { MEDIA_KIND_LABEL, type MediaKind } from "@/lib/media/core";
import { deskContext } from "@/lib/media/desk-data";
import { requireMediaDesk } from "@/lib/media/session";

export const metadata: Metadata = { title: "New submission" };

export default async function NewMedia({ searchParams }: PageProps<"/media-desk/new">) {
  const { identity, isAdmin } = await requireMediaDesk();
  const raw = (await searchParams).kind;
  const kind: MediaKind = raw === "VIDEO" || raw === "STORY" ? raw : "PHOTOS";
  const ctx = await deskContext();
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-extrabold uppercase">Submit {MEDIA_KIND_LABEL[kind].toLowerCase()}</h1>
      <MediaEditor kind={kind} ctx={ctx} userId={identity.id} isAdmin={isAdmin} />
    </div>
  );
}
