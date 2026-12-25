/** Pure helpers for numbered, link-based pagination (works without JavaScript). */

/** Page number from ?page=, never below 1 (anything unusable is page 1). */
export function pageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d{1,6}$/.test(raw)) return 1;
  return Math.max(1, Number(raw));
}

export const pageCount = (total: number, size: number): number => Math.max(1, Math.ceil(total / size));

/** Page numbers to show: first, last and the neighbours of the current page; null marks a gap. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  const show = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  for (const p of show) {
    const last = out[out.length - 1];
    // A gap of one page is shown as that page, not as "…".
    if (typeof last === "number" && p - last === 2) out.push(last + 1);
    else if (typeof last === "number" && p - last > 2) out.push(null);
    out.push(p);
  }
  return out;
}

/** "/results?competition=x&page=2": empty values and page 1 are left out, so each page has one address. */
export function listHref(base: string, params: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === "" || (k === "page" && Number(v) <= 1)) continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}
