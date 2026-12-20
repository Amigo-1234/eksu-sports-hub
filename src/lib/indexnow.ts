import "server-only";
import { SITE_URL } from "./seo";

/*
 * IndexNow: tells Bing and the other participating search engines (Yandex,
 * Seznam, Naver, …) that public pages changed, so they re-crawl sooner. Google
 * does not use IndexNow; for Google the sitemap + Search Console is the route.
 *
 * Cheap by design (Render free tier): in-memory de-duplication (a URL is sent
 * at most once per 15 minutes), batches of up to 100 URLs, at most one request
 * every 30 seconds, never throws, never blocks the caller. Production only.
 * Switch off with INDEXNOW=off.
 */

/** Public by design: search engines fetch it from /indexnow-key.txt to confirm we own the site. */
export const INDEXNOW_KEY = "730e68ad53b47909e0786ef716bff5ef";
const HOST = new URL(SITE_URL).host;
const KEY_LOCATION = `${SITE_URL}/indexnow-key.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";
const DEDUPE_MS = 15 * 60_000;
const MIN_GAP_MS = 30_000;
const MAX_BATCH = 100;

export interface IndexNowLog {
  at: string;
  reason: string;
  urls: number;
  status: number | "error" | "skipped";
  detail?: string;
}

const sent = new Map<string, number>();
const queue = new Map<string, string>(); // url -> reason
const history: IndexNowLog[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let lastSend = 0;

const enabled = () =>
  process.env.NODE_ENV === "production" && (process.env.INDEXNOW ?? "on").trim().toLowerCase() !== "off" && (process.env.PUBLIC_DATA_SOURCE ?? "").trim() !== "mock";

function log(entry: IndexNowLog) {
  history.unshift(entry);
  history.length = Math.min(history.length, 40);
  console.log(`[indexnow] ${entry.reason}: ${entry.urls} url(s) → ${entry.status}${entry.detail ? ` (${entry.detail})` : ""}`);
}

/** Recent submissions on this server (newest first), for Admin → SEO. */
export const indexNowHistory = (): IndexNowLog[] => [...history];

/** Queue public paths (e.g. "/teams/eksu-galacticos") for IndexNow. Safe to call from anywhere. */
export function notifyIndexNow(paths: (string | null | undefined)[], reason: string): void {
  if (!enabled()) return;
  const now = Date.now();
  for (const p of paths) {
    if (!p) continue;
    const url = new URL(p, SITE_URL).toString();
    if (now - (sent.get(url) ?? 0) < DEDUPE_MS) continue;
    queue.set(url, reason);
  }
  if (queue.size === 0 || timer) return;
  timer = setTimeout(flush, Math.max(0, lastSend + MIN_GAP_MS - now));
}

async function flush() {
  timer = null;
  if (queue.size === 0) return;
  const batch = [...queue.entries()].slice(0, MAX_BATCH);
  for (const [u] of batch) queue.delete(u);
  const reasons = [...new Set(batch.map(([, r]) => r))].join(", ");
  const urlList = batch.map(([u]) => u);
  lastSend = Date.now();
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: KEY_LOCATION, urlList }),
      signal: AbortSignal.timeout(10_000),
    });
    // 200/202 accepted; 422/403 mean a key or URL problem worth seeing in the log.
    if (res.ok) for (const u of urlList) sent.set(u, Date.now());
    log({ at: new Date().toISOString(), reason: reasons, urls: urlList.length, status: res.status, detail: res.ok ? undefined : (await res.text().catch(() => "")).slice(0, 160) });
  } catch (e) {
    log({ at: new Date().toISOString(), reason: reasons, urls: urlList.length, status: "error", detail: e instanceof Error ? e.message : String(e) });
  }
  // Prune the de-duplication map so it never grows without bound.
  const cutoff = Date.now() - DEDUPE_MS;
  for (const [u, t] of sent) if (t < cutoff) sent.delete(u);
  if (queue.size > 0) timer = setTimeout(flush, MIN_GAP_MS);
}
