import { cookies } from "next/headers";
import { MobileNav, Sidebar } from "@/components/admin/Sidebar";
import { NAV_COOKIE, readNavState } from "@/components/admin/nav-state";
import { SignOut } from "@/components/admin/SignOut";
import { Toolbar } from "@/components/admin/Toolbar";
import { requireAdmin } from "@/lib/admin/permissions";

/**
 * Admin shell. requireAdmin() runs here AND in every page/data loader (layouts
 * are not re-rendered on client navigation, so they cannot be the only gate).
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin();
  const nav = readNavState((await cookies()).get(NAV_COOKIE)?.value);
  const who = (
    <div className="mt-1 flex items-center gap-2 rounded-md px-2.5 py-1.5">
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13px] font-semibold">{admin.displayName}</p>
        <p className="truncate text-[11.5px] text-white/60">{admin.email}</p>
      </div>
      <SignOut className="h-9 rounded-md border border-white/25 px-2.5 text-[12px] font-semibold whitespace-nowrap text-white hover:bg-white/10 lg:h-7" />
    </div>
  );
  return (
    <div className="admin-theme flex min-h-dvh flex-1">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Sidebar initial={nav} account={who} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-2 sm:px-4 lg:px-6">
          <MobileNav account={who} />
          <Toolbar name={admin.displayName} email={admin.email} signOut={<SignOut className="flex h-9 w-full items-center rounded-md px-1.5 text-[13.5px] font-medium hover:bg-subtle" />} />
        </header>
        <main id="admin-main" className="mx-auto w-full max-w-[100rem] min-w-0 flex-1 px-4 py-4 sm:px-6 lg:py-5">
          {children}
        </main>
      </div>
    </div>
  );
}
