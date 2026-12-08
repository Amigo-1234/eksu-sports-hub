import "server-only";
import { DATA_SOURCE_KIND } from "@/lib/data";
import { serviceClient } from "@/lib/registration/server";

/** Calls a service_fan_* function; null when the database is unavailable or the call fails. */
export async function fanRpc<T>(
  fn: string,
  args: Record<string, unknown>,
): Promise<T | null> {
  const db = DATA_SOURCE_KIND === "live" ? serviceClient() : null;
  if (!db) return null;
  const { data, error } = await db.rpc(fn, args);
  return error ? null : (data as T);
}
