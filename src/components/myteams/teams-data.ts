"use client";

import { useEffect, useState } from "react";
import type { PickerData } from "@/lib/picker";

export type TeamsData = PickerData & { now: number };

const URL = "/api/teams-data";

declare global {
  interface Window {
    /** Started by the page itself, before the app code has loaded (see EARLY). */
    __teamsData?: Promise<Response>;
  }
}

/** For the page HTML: someone with starred teams gets them as early as possible. */
export const EARLY = `if((localStorage.getItem("eksu-my-teams-v1")||"[]").length>2)window.__teamsData=fetch("${URL}")`;

/** Team data, asked for only once `needed` (most first visits never are). */
export function useTeamsData(needed: boolean) {
  const [data, setData] = useState<TeamsData | null>(null);
  const [failed, setFailed] = useState(false);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!needed) return;
    let on = true;
    const early = window.__teamsData;
    window.__teamsData = undefined;
    (early ?? fetch(URL))
      .catch(() => fetch(URL))
      .then((r) => (r.ok ? (r.json() as Promise<TeamsData>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!on) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (on) setFailed(true);
      });
    return () => {
      on = false;
    };
  }, [needed, attempt]);

  return { data, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1); } };
}
