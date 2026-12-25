/*
 * Client-side state for the light sign-in. The name is cached in localStorage
 * so returning visitors never see the welcome screen flash; the server (device
 * cookie) stays the source of truth.
 *
 * status: "checking" (asking the server), "needed" (show the welcome screen),
 * "done" (signed in, or the feature is off). The first-visit onboarding waits
 * for "done" so the two overlays never stack.
 */

export const VISITOR_KEY = "eksu-visitor-v1";

export type GateStatus = "checking" | "needed" | "done";

interface Cached {
  name: string;
  seen?: string; // WAT date of the last visit we reported
}

let status: GateStatus | null = null;
const listeners = new Set<() => void>();

export function readVisitor(): Cached | null {
  try {
    const raw = localStorage.getItem(VISITOR_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Cached;
    return typeof v?.name === "string" && v.name ? v : null;
  } catch {
    return null;
  }
}

export function writeVisitor(v: Cached) {
  try {
    localStorage.setItem(VISITOR_KEY, JSON.stringify(v));
  } catch {
    /* private mode — the cookie still identifies the device */
  }
}

export function gateStatus(): GateStatus {
  if (status === null) status = readVisitor() ? "done" : "checking";
  return status;
}

export function setGateStatus(s: GateStatus) {
  if (status === s) return;
  status = s;
  listeners.forEach((l) => l());
}

export function subscribeGate(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Today's date in West Africa Time, YYYY-MM-DD. */
export function todayWat(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

/*
 * Engagement: first-visit overlays (the light sign-in and the onboarding
 * slides) wait until the visitor has seen the content they came for — a second
 * page, or ~30 s on the first one. Someone arriving from Google or a shared
 * link lands on the score/story itself, not on a full-screen form (Google's
 * page-experience guidance treats landing-page interstitials as intrusive).
 * Crawlers and automated browsers never see the overlays.
 */
const ENGAGE_KEY = "eksu-pv";
const ENGAGE_AFTER_MS = 30_000;
const BOT_UA = /bot|crawl|spider|slurp|mediapartners|google-|lighthouse|headless|preview|facebookexternalhit|whatsapp|telegram/i;
let engagedFlag: boolean | null = null;
const engageListeners = new Set<() => void>();

function isAutomated(): boolean {
  try {
    return Boolean(navigator.webdriver) || BOT_UA.test(navigator.userAgent);
  } catch {
    return true;
  }
}

function setEngaged() {
  if (engagedFlag) return;
  engagedFlag = true;
  engageListeners.forEach((l) => l());
}

export function engaged(): boolean {
  if (engagedFlag === null) {
    let views = 0;
    try {
      views = Number(sessionStorage.getItem(ENGAGE_KEY) ?? "0");
    } catch {
      /* storage blocked */
    }
    engagedFlag = views >= 2 && !isAutomated();
  }
  return engagedFlag;
}

/** Record a page view (call on every client navigation). Starts the 30 s timer on the first view. */
export function notePageView(): () => void {
  if (isAutomated()) return () => {};
  let views = 0;
  try {
    views = Number(sessionStorage.getItem(ENGAGE_KEY) ?? "0") + 1;
    sessionStorage.setItem(ENGAGE_KEY, String(views));
  } catch {
    views = 1;
  }
  if (views >= 2) {
    setEngaged();
    return () => {};
  }
  const t = setTimeout(setEngaged, ENGAGE_AFTER_MS);
  return () => clearTimeout(t);
}

export function subscribeEngaged(cb: () => void) {
  engageListeners.add(cb);
  return () => {
    engageListeners.delete(cb);
  };
}
