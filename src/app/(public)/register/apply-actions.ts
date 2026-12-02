"use server";

import { revalidatePath } from "next/cache";
import type { ApplicationInput, ApplicationResult } from "@/lib/registration/application-types";
import { cleanPhone, isUuid } from "@/lib/registration/rules";
import { callerKey, publicMessage, serviceClient } from "@/lib/registration/server";

/*
 * Submit a competition team application. Server only: rebuilds the payload
 * field by field; Postgres (service_submit_team_application) validates it
 * all again, rate-limits per connection and checks the window is open.
 * Matric numbers never leave this request except into the private tables.
 */
const UNAVAILABLE = "Registration is not available right now. Please try again later.";
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const id = (v: unknown) => (isUuid(v) ? (v as string) : null);

export async function submitTeamApplication(input: ApplicationInput): Promise<ApplicationResult> {
  const db = serviceClient();
  if (!db) return { ok: false, error: UNAVAILABLE };
  if (!input || !Array.isArray(input.players) || input.players.length > 60) return { ok: false, error: "Check the squad and try again." };
  const kind = ["FACULTY", "DEPARTMENT", "OTHER"].includes(String(input.new_team?.kind)) ? input.new_team!.kind : null;
  const payload = {
    id: id(input.id),
    window_id: id(input.window_id),
    team_id: id(input.team_id),
    new_team:
      input.team_id || !input.new_team
        ? null
        : {
            name: str(input.new_team.name, 60),
            kind,
            faculty_id: id(input.new_team.faculty_id),
            faculty_name: str(input.new_team.faculty_name, 80),
            department_id: id(input.new_team.department_id),
            manager: str(input.new_team.manager, 80),
            captain: str(input.new_team.captain, 80),
          },
    rules_id: id(input.rules_id),
    accept_rules: input.accept_rules === true,
    submitter: { name: str(input.submitter?.name, 80), phone: cleanPhone(str(input.submitter?.phone, 20)), email: str(input.submitter?.email, 120) },
    players: input.players.map((p) => ({
      id: id(p?.id),
      full_name: str(p?.full_name, 80),
      matric_number: str(p?.matric_number, 40),
      faculty_id: id(p?.faculty_id),
      department_id: id(p?.department_id),
      department_name: str(p?.department_name, 80),
      shirt_number: Number.parseInt(String(p?.shirt_number ?? ""), 10) || null,
      position: str(p?.position, 8),
      captain: p?.captain === true,
    })),
  };
  try {
    const res = await db.rpc("service_submit_team_application", { p: payload, p_rate_key: await callerKey() });
    if (res.error) {
      if (!res.error.code?.startsWith("EK")) console.error("[application] submit failed", res.error.code);
      return { ok: false, error: publicMessage(res.error, "Your application could not be submitted. Please try again.") };
    }
    const r = res.data as { reference: string; team: string; players: number; competition: string };
    revalidatePath("/admin/registrations");
    return { ok: true, reference: r.reference, team: r.team, players: r.players, competition: r.competition };
  } catch {
    return { ok: false, error: UNAVAILABLE };
  }
}
