import Image from "next/image";
import Link from "next/link";
import { signOutMediaDesk } from "@/lib/media/desk-actions";
import { requireMediaDesk } from "@/lib/media/session";
import crest from "../../../../public/brand/eksu-crest-192.png";

export default async function DeskLayout({ children }: LayoutProps<"/media-desk">) {
  const { identity, isAdmin } = await requireMediaDesk();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-3 px-4">
          <Link href="/media-desk" className="flex min-w-0 items-center gap-2">
            <Image src={crest} alt="" width={28} height={28} />
            <span className="font-display text-lg leading-none font-extrabold tracking-wide uppercase">Media desk</span>
          </Link>
          <span className="ml-auto truncate text-xs text-ink-muted">{identity.displayName}</span>
          {isAdmin && (
            <Link href="/admin/media" className="shrink-0 text-xs font-bold text-brand-700 underline">
              Inbox
            </Link>
          )}
          <form action={signOutMediaDesk}>
            <button type="submit" className="h-9 shrink-0 rounded-lg border border-line-strong px-3 text-xs font-bold">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">{children}</main>
    </div>
  );
}
