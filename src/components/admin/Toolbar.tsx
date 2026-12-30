"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Alert } from "@/lib/admin/data/alerts";
import { CommandPalette } from "./CommandPalette";
import { Menu } from "./Menu";
import { CREATE, crumbs } from "./nav";
import { NavIcon } from "./NavIcon";

const FRESH = 60_000;
const icon = "relative grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink lg:size-9";

/** Read once, and again when you move to another page after a minute. No timer runs in the background. */
function useAlerts(pathname: string): Alert[] {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const last = useRef(0);
  useEffect(() => {
    if (Date.now() - last.current < FRESH) return;
    last.current = Date.now();
    fetch("/admin/api/alerts", { headers: { accept: "application/json" } })
      .then((r) => (r.ok && !r.redirected ? r.json() : null))
      .then((d: { alerts: Alert[] } | null) => d && setAlerts(d.alerts))
      .catch(() => {});
  }, [pathname]);
  return alerts;
}

export function Toolbar({ name, email, signOut }: { name: string; email: string; signOut: React.ReactNode }) {
  const pathname = usePathname();
  const trail = crumbs(pathname);
  const alerts = useAlerts(pathname);
  const urgent = alerts.some((a) => a.urgent);
  return (
    <>
      <nav aria-label="Where you are" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center text-[13.5px]">
          {trail.map((c, i) => {
            const last = i === trail.length - 1;
            return (
              <li key={i} className={`flex min-w-0 items-center ${last ? "" : "shrink-0 max-md:hidden"}`}>
                {c.href ? (
                  <Link href={c.href} className="truncate text-ink-muted hover:text-ink hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span className={`truncate ${last ? "font-semibold" : "text-ink-muted"}`} aria-current={last ? "page" : undefined}>
                    {c.label}
                  </span>
                )}
                {!last && <NavIcon name="chevron" size={12} className="mx-1.5 text-ink-faint" />}
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="flex shrink-0 items-center gap-0.5 lg:gap-1.5">
        <CommandPalette />
        <Menu
          hotkey="c"
          trigger={
            <>
              <NavIcon name="plus" size={16} />
              <span className="max-lg:sr-only">Create</span>
            </>
          }
          triggerClass="inline-flex size-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold hover:bg-subtle lg:h-9 lg:w-auto lg:bg-brand-700 lg:px-3 lg:text-white lg:hover:bg-brand-800"
          items={CREATE}
        />
        <Menu
          label={alerts.length ? `Alerts: ${alerts.map((a) => `${a.count} ${a.label}`).join(", ")}` : "Alerts: none"}
          trigger={
            <>
              <NavIcon name="bell" />
              {alerts.length > 0 && <span className={`absolute top-2 right-2 size-2 rounded-full ring-2 ring-surface ${urgent ? "bg-live" : "bg-accent-500"}`} aria-hidden="true" />}
            </>
          }
          triggerClass={`${icon} max-sm:hidden`}
          items={alerts.map((a) => ({ href: a.href, label: `${a.count} ${a.label}` }))}
          header={alerts.length ? null : <p className="px-2.5 py-3 text-[13px] text-ink-muted">Nothing urgent.</p>}
        />
        <Menu
          label={`Account: ${name}`}
          trigger={
            <span className="grid size-8 place-items-center rounded-full bg-brand-100 text-[13px] font-bold text-brand-700 lg:size-7" aria-hidden="true">
              {name.trim().charAt(0).toUpperCase() || "A"}
            </span>
          }
          triggerClass={`${icon} max-sm:hidden`}
          header={
            <div className="border-b border-line px-2.5 pt-1.5 pb-2.5">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-ink-muted">{email}</p>
            </div>
          }
          items={[
            { href: "/", label: "Open the public site", icon: "external", external: true },
            { href: "/admin/settings", label: "Settings", icon: "settings" },
          ]}
          footer={<div className="border-t border-line p-1.5">{signOut}</div>}
        />
      </div>
    </>
  );
}
