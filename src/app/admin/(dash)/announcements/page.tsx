import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { btn, Card, Empty, PageTitle } from "@/components/admin/ui";
import { createAnnouncementCard, duplicateAnnouncementCard } from "@/lib/admin/actions/announcements";
import { listAnnouncementCards } from "@/lib/admin/data/announcements";
import { ACCENTS } from "@/lib/announcements";
import { formatWatDateTime } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Announcement Cards" };

function NewCard({ label = "New card" }: { label?: string }) {
  return (
    <ActionForm action={createAnnouncementCard}>
      <Submit className={btn.primary} pendingLabel="Creating…">
        {label}
      </Submit>
    </ActionForm>
  );
}

export default async function AnnouncementCardsPage() {
  const cards = await listAnnouncementCards();
  return (
    <>
      <PageTitle
        title="Announcement Cards"
        description="Design official announcements with the EKSU look, then download them as sharp PNGs (A4, social or square) or print them. Cards stay here as drafts you can reopen, edit or duplicate."
        actions={cards ? <NewCard /> : undefined}
      />
      {cards === null ? (
        <Card>
          <p className="text-sm">
            <b>One-time database update needed.</b> Run the Announcement Cards SQL (supabase/migrations/20261225120000_announcement_cards.sql) in the Supabase SQL editor, then reload this page.
          </p>
        </Card>
      ) : (
        <Card>
          {cards.length === 0 ? (
            <Empty title="No announcement cards yet" action={<NewCard label="Create the first card" />} />
          ) : (
            <ul className="divide-y divide-line">
              {cards.map((card) => (
                <li key={card.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <span className="size-3 flex-none rounded-full" style={{ background: ACCENTS[card.content.accent].main }} aria-hidden />
                  <Link href={`/admin/announcements/${card.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block font-bold break-words">{card.title}</span>
                    <span className="block text-sm text-ink-muted">
                      {card.content.kicker || "Announcement"} · edited {formatWatDateTime(card.updated_at)}
                    </span>
                  </Link>
                  <Link href={`/admin/announcements/${card.id}`} className={btn.small}>
                    Edit
                  </Link>
                  <ActionForm action={duplicateAnnouncementCard} hideMessage>
                    <input type="hidden" name="id" value={card.id} />
                    <Submit className={btn.small} pendingLabel="Copying…">
                      Duplicate
                    </Submit>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
