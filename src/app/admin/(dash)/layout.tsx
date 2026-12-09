import Image from "next/image";
import Link from "next/link";
import { MobileNav, NavLinks } from "@/components/admin/AdminNav";
import { SignOut } from "@/components/admin/SignOut";
import { requireAdmin } from "@/lib/admin/permissions";
import crest from "../../../../public/brand/eksu-crest-192.png";

/**
 * Admin shell. requireAdmin() runs here AND in every page/data loader (layouts
 * are not re-rendered on client navigation, so they cannot be the only gate).
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin();
  const who = (
    <div className="flex items-center justify-between gap-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-400 text-sm font-extrabold text-[#3d0d1e]" aria-hidden="true">
        {admin.displayName.trim().charAt(0).toUpperCase() || "A"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{admin.displayName}</p>
        <p className="truncate text-xs opacity-60">{admin.email}</p>
      </div>
      <SignOut />
    </div>
  );
  return (
    <div className="flex min-h-dvh flex-1">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-gradient-to-b from-[#4a1024] via-[#3d0d1e] to-[#22070f] text-white lg:flex">
        <Link href="/admin" className="flex h-16 items-center gap-3 px-5">
          <span className="grid size-9 place-items-center rounded-xl bg-white p-1 shadow-sm">
            <Image src={crest} alt="" width={28} height={28} />
          </span>
          <span className="leading-none">
            <span className="block text-[11px] font-bold tracking-[0.18em] text-accent-400 uppercase">EKSU Sports</span>
            <span className="text-[17px] font-extrabold tracking-tight">Admin console</span>
          </span>
        </Link>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <NavLinks dark />
        </div>
        <div className="m-3 rounded-xl bg-white/8 p-3 ring-1 ring-white/10">{who}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line/70 bg-canvas/85 px-3 backdrop-blur-md sm:px-4 lg:h-16 lg:px-8">
          <MobileNav footer={who} />
          <Link href="/admin" className="flex min-w-0 items-center gap-2 lg:hidden">
            <Image src={crest} alt="" width={28} height={28} className="shrink-0" />
            <span className="truncate font-display text-lg font-extrabold uppercase">Admin</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/" className="hidden h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-semibold text-ink ring-1 ring-line transition hover:text-brand-700 hover:ring-brand-300 sm:inline-flex">
              View public site ↗
            </Link>
            <span className="hidden max-w-48 truncate text-sm text-ink-muted lg:inline" title={admin.email}>
              {admin.displayName}
            </span>
          </div>
        </header>
        <main id="admin-main" className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
