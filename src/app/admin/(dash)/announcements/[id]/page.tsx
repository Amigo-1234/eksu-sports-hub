import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnnouncementEditor } from "@/components/admin/announcements/AnnouncementEditor";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { ConfirmAction } from "@/components/admin/ConfirmAction";
import { btn, PageTitle } from "@/components/admin/ui";
import { deleteAnnouncementCard, duplicateAnnouncementCard } from "@/lib/admin/actions/announcements";
import { getAnnouncementCard } from "@/lib/admin/data/announcements";

export const metadata: Metadata = { title: "Edit announcement card" };

export default async function EditAnnouncementCardPage({ params }: PageProps<"/admin/announcements/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const card = await getAnnouncementCard(id);
  if (!card) notFound();
  return (
    <>
      <PageTitle
        title={card.title}
        back={{ href: "/admin/announcements", label: "Announcement Cards" }}
        actions={
          <div className="flex flex-wrap gap-2">
            <ActionForm action={duplicateAnnouncementCard}>
              <input type="hidden" name="id" value={card.id} />
              <Submit className={btn.small} pendingLabel="Copying…">
                Duplicate
              </Submit>
            </ActionForm>
            <ConfirmAction action={deleteAnnouncementCard} hidden={{ id: card.id }} trigger="Delete" triggerClass={btn.small} title={`Delete “${card.title}”?`} body="The card is removed for every admin. Images you already downloaded are not affected." confirmLabel="Delete card" />
          </div>
        }
      />
      <AnnouncementEditor id={card.id} initial={card.content} />
    </>
  );
}
