import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MediaEditor } from "@/components/media/MediaEditor";
import { contributorStatus, MEDIA_KIND_LABEL } from "@/lib/media/core";
import { deskContext, getMediaItem, signedUrls } from "@/lib/media/desk-data";
import { requireMediaDesk } from "@/lib/media/session";

export const metadata: Metadata = { title: "Submission" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditMedia({ params }: PageProps<"/media-desk/[id]">) {
  const { identity, isAdmin } = await requireMediaDesk();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [ctx, item] = await Promise.all([deskContext(), getMediaItem(id)]);
  if (!item) notFound();
  const previews = await signedUrls(item.photos.map((p) => p.thumb));
  const st = contributorStatus(item.status);
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-bold tracking-widest text-ink-muted uppercase">
          {MEDIA_KIND_LABEL[item.kind]} · {st.label}
        </p>
        <h1 className="font-display text-3xl leading-tight font-extrabold uppercase">{item.title || "Untitled"}</h1>
      </div>
      <MediaEditor kind={item.kind} ctx={ctx} userId={identity.id} isAdmin={isAdmin} item={item} previews={previews} />
      {item.events.length > 0 && (
        <details className="rounded-xl border border-line bg-surface p-3 text-sm">
          <summary className="cursor-pointer font-bold">History</summary>
          <ol className="mt-2 space-y-1">
            {item.events.map((e, n) => (
              <li key={n} className="text-ink-muted">
                {new Date(e.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" })} · {e.action.replaceAll("_", " ").toLowerCase()}
                {e.actor ? ` · ${e.actor}` : ""}
                {e.note ? `: ${e.note}` : ""}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
