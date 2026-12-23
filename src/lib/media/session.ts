import "server-only";
import { redirect } from "next/navigation";
import { getAdminSession, type AdminIdentity } from "@/lib/admin/permissions";

/**
 * Media desk access: team media representatives (role MEDIA) and admins.
 * Reuses the admin session lookup (roles read from Postgres for the signed-in
 * user). Postgres re-checks the role and the team on every call
 * (private.require_media / is_media_rep_for), so this only routes people.
 */
export type MediaDeskSession =
  | { kind: "anonymous" | "unconfigured" }
  | { kind: "deactivated" | "forbidden"; identity: AdminIdentity }
  | { kind: "ok"; identity: AdminIdentity; isAdmin: boolean };

export async function getMediaDeskSession(): Promise<MediaDeskSession> {
  const s = await getAdminSession();
  if (s.kind === "admin") return { kind: "ok", identity: s.identity, isAdmin: true };
  if (s.kind === "forbidden") return s.identity.roles.includes("MEDIA") ? { kind: "ok", identity: s.identity, isAdmin: false } : s;
  if (s.kind === "deactivated") return s;
  return { kind: s.kind };
}

export async function requireMediaDesk(): Promise<{ identity: AdminIdentity; isAdmin: boolean }> {
  const s = await getMediaDeskSession();
  if (s.kind === "ok") return s;
  if (s.kind === "anonymous") redirect("/media-desk/login");
  redirect("/media-desk/login?denied=1");
}
