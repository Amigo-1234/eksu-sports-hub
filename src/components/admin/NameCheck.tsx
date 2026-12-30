"use client";

import Link from "next/link";
import { useState } from "react";
import type { SearchGroup, SearchItem } from "@/lib/admin/search";
import { Field, inputCls } from "./ui";

/**
 * Player name with a look for people already registered under that name, asked
 * once when you leave the field. Only a reminder: the database still refuses a
 * student number that is already used.
 */
export function NameCheck() {
  const [same, setSame] = useState<SearchItem[]>([]);
  const look = async (name: string) => {
    if (name.trim().length < 3) return setSame([]);
    try {
      const r = await fetch(`/admin/api/search?q=${encodeURIComponent(name.trim())}`);
      const d = r.ok && !r.redirected ? ((await r.json()) as { groups: SearchGroup[] }) : null;
      setSame(d?.groups.find((g) => g.title === "Players")?.items ?? []);
    } catch {
      setSame([]);
    }
  };
  return (
    <div className="min-w-0">
      <Field label="Player name">
        <input name="display_name" required maxLength={80} className={inputCls} autoComplete="off" onBlur={(e) => look(e.target.value)} onInput={() => same.length && setSame([])} />
      </Field>
      <div role="status">
        {same.length > 0 && (
          <div className="mt-2 rounded-lg border border-warn/35 bg-warn-soft px-3 py-2 text-[13px]">
            <p className="font-semibold">Already registered under this name. Same person?</p>
            <ul>
              {same.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} target="_blank" className="font-medium text-brand-fg underline">
                    {p.label}
                  </Link>
                  {p.detail && <span className="text-ink-muted">, {p.detail}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
