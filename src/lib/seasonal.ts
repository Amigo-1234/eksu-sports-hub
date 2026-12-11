/**
 * Seasonal (Christmas 2026) decorations switch. TEMPORARY: delete this file,
 * src/components/seasonal/ and the few `christmas` lines in PublicShell/AppHeader
 * after the season. It also turns itself off at the end of the window below,
 * so the site goes back to normal even before that cleanup.
 *
 * Override with SEASONAL_CHRISTMAS=on|off (env) to force it either way.
 */
export const CHRISTMAS_START = Date.parse("2026-12-10T23:00:00Z"); // 11 Dec 2026, 00:00 WAT
export const CHRISTMAS_END = Date.parse("2026-12-26T23:00:00Z"); // 27 Dec 2026, 00:00 WAT

export function christmasActive(now: number, override?: string | undefined): boolean {
  const o = override?.trim().toLowerCase();
  if (o === "on") return true;
  if (o === "off") return false;
  return now >= CHRISTMAS_START && now < CHRISTMAS_END;
}
