import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { NewsFields } from "@/components/admin/NewsFields";
import { btn, Card, PageTitle } from "@/components/admin/ui";
import { createNews } from "@/lib/admin/actions/news";
import { newsAiStatus, newsMatchOptions, newsRefOptions } from "@/lib/admin/data/news";

export const metadata: Metadata = { title: "New story" };

export default async function NewNewsPage({ searchParams }: PageProps<"/admin/news/new">) {
  const { player } = await searchParams;
  const [matches, refs, ai] = await Promise.all([newsMatchOptions(), newsRefOptions(), newsAiStatus()]);
  return (
    <>
      <PageTitle
        title="New story"
        back={{ href: "/admin/news", label: "Newsroom" }}
        description="Add photos, say what happened, and let the AI write it. Check it, then press Publish."
      />
      <Card>
        <ActionForm action={createNews} guard>
          <NewsFields matches={matches} refs={refs} ai={ai} playerId={typeof player === "string" ? player : undefined} />
          <div className="mt-5 flex flex-wrap gap-2">
            <Submit className={btn.primary} name="intent" value="publish" pendingLabel="Publishing…">Publish</Submit>
            <Submit className={btn.secondary} name="intent" value="draft">Save draft</Submit>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
