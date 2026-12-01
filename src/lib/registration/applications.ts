import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";
import type { PortalWindow, TeamApplicationWindow } from "./application-types";

/*
 * Competition registration portal + team applications (read anonymously,
 * always fresh). Only public windows (OPEN or CLOSED) are visible; a DRAFT
 * window stays private while the Sports Directorate prepares it.
 */
function anon() {
  const env = supabaseEnv();
  if (!env.ok) throw new Error(env.error);
  return createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export async function getPortal(): Promise<PortalWindow[]> {
  const { data, error } = await anon().rpc("public_registration_portal");
  if (error) return []; // older database: no portal yet
  return (data as PortalWindow[] | null) ?? [];
}

export async function getApplicationWindow(slug: string): Promise<TeamApplicationWindow | null> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const { data, error } = await anon().rpc("public_team_application", { p_slug: slug });
  if (error) return null;
  return (data as TeamApplicationWindow | null) ?? null;
}
