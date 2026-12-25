import type { Metadata } from "next";
import { PostComposer } from "@/components/admin/PostComposer";
import { PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/permissions";
import { deskContext } from "@/lib/media/desk-data";

export const metadata: Metadata = { title: "Create media post" };

export default async function NewPost() {
  const admin = await requireAdmin();
  const ctx = await deskContext();
  return (
    <>
      <PageTitle back={{ href: "/admin/media", label: "Media Centre" }} title="Create post" description="Goes live as soon as you publish. No review needed." />
      <PostComposer ctx={ctx} userId={admin.id} />
    </>
  );
}
