export type NavIconName =
  | "dashboard" | "trophy" | "calendar" | "shield" | "shirt" | "users" | "clipboard" | "live" | "table" | "log" | "settings" | "season"
  | "building" | "pin" | "check" | "squad" | "inbox" | "news" | "alert" | "image" | "card" | "heart" | "chart" | "search" | "plus" | "bell"
  | "panel" | "external" | "chevron" | "user";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  /** Other words people search for (command palette). */
  words?: string;
}

export interface NavGroup {
  key: string;
  heading?: string;
  items: NavItem[];
}

/**
 * The whole admin menu. Every page is here or is a tab of a page that is here.
 * Past screening decisions (/admin/screening) are a tab of Players: screening is
 * switched off in the `screening_required` setting.
 */
export const NAV: NavGroup[] = [
  { key: "home", items: [{ href: "/admin", label: "Dashboard", icon: "dashboard", words: "home overview today to do" }] },
  {
    key: "matches",
    heading: "Match operations",
    items: [
      { href: "/admin/matches", label: "Fixtures", icon: "calendar", words: "matches games results schedule" },
      { href: "/admin/matchday", label: "Matchday Control", icon: "check", words: "checklist kick-off prepare" },
      { href: "/admin/live", label: "Live Monitor", icon: "live", words: "live matches now" },
      { href: "/admin/matches/attention", label: "Needs attention", icon: "alert", words: "records missing gaps issues" },
      { href: "/admin/assignments", label: "Operator assignments", icon: "clipboard", words: "assign operators backup primary" },
    ],
  },
  {
    key: "competitions",
    heading: "Competitions",
    items: [
      { href: "/admin/competitions", label: "Competitions", icon: "trophy", words: "league cup tournament groups draw" },
      { href: "/admin/standings", label: "Standings", icon: "table", words: "league table points" },
      { href: "/admin/seasons", label: "Seasons", icon: "season", words: "year session" },
    ],
  },
  {
    key: "people",
    heading: "Teams & players",
    items: [
      { href: "/admin/teams", label: "Teams", icon: "shield", words: "clubs crest badge" },
      { href: "/admin/players", label: "Players", icon: "shirt", words: "student register photos" },
      { href: "/admin/squads", label: "Squads", icon: "squad", words: "shirt numbers captain paste" },
      { href: "/admin/registrations", label: "Registrations", icon: "inbox", words: "windows applications team entry form" },
    ],
  },
  {
    key: "content",
    heading: "Content",
    items: [
      { href: "/admin/news", label: "Newsroom", icon: "news", words: "sports news stories articles report" },
      { href: "/admin/media", label: "Media Centre", icon: "image", words: "photos video highlights" },
      { href: "/admin/announcements", label: "Announcement cards", icon: "card", words: "poster notice" },
    ],
  },
  {
    key: "fans",
    heading: "Supporters",
    items: [
      { href: "/admin/fan-zone", label: "Fan Zone", icon: "heart", words: "comments polls prediction league" },
      { href: "/admin/visitors", label: "Visitors", icon: "chart", words: "traffic analytics audience" },
      { href: "/admin/seo", label: "Search listings", icon: "search", words: "seo google" },
    ],
  },
  {
    key: "management",
    heading: "Management",
    items: [
      { href: "/admin/staff", label: "Staff & roles", icon: "users", words: "operators accounts invite permission" },
      { href: "/admin/applications", label: "Operator applications", icon: "inbox", words: "volunteer apply practice" },
      { href: "/admin/faculties", label: "Faculties", icon: "building", words: "departments" },
      { href: "/admin/venues", label: "Venues", icon: "pin", words: "ground pitch stadium" },
      { href: "/admin/audit", label: "Audit log", icon: "log", words: "history changes who" },
      { href: "/admin/settings", label: "Settings", icon: "settings", words: "system ai usage" },
    ],
  },
];

export interface Tab {
  href: string;
  label: string;
}

/** Jobs that belong to a page and used to be buttons on it. */
export const FIXTURE_TABS: Tab[] = [
  { href: "/admin/matches", label: "All fixtures" },
  { href: "/admin/matches/results", label: "Missing results" },
  { href: "/admin/matches/scorers", label: "Missing scorers" },
  { href: "/admin/matches/attention", label: "Needs attention" },
  { href: "/admin/matches/break", label: "Postpone & reschedule" },
  { href: "/admin/matches/round-up", label: "Round-up graphic" },
];
export const PLAYER_TABS: Tab[] = [
  { href: "/admin/players", label: "All players" },
  { href: "/admin/players/photos", label: "Photos & consent" },
  { href: "/admin/screening", label: "Past screening" },
];
export const MEDIA_TABS: Tab[] = [
  { href: "/admin/media", label: "Posts" },
  { href: "/admin/media/reps", label: "Media representatives" },
];
export const REGISTRATION_TABS: Tab[] = [
  { href: "/admin/registrations", label: "Registrations" },
  { href: "/admin/registrations/windows", label: "Registration windows" },
];
export const FAN_TABS: Tab[] = [
  { href: "/admin/fan-zone", label: "Comments & polls" },
  { href: "/admin/fan-zone/league", label: "Prediction League" },
];

/** The "Create" menu, in the order the work usually happens. */
export const CREATE: NavItem[] = [
  { href: "/admin/matches/new", label: "Fixture", icon: "calendar", words: "add new match game" },
  { href: "/admin/matches/import", label: "Fixtures from a message or poster", icon: "clipboard", words: "import paste whatsapp screenshot" },
  { href: "/admin/players/new", label: "Player", icon: "shirt", words: "add register new" },
  { href: "/admin/teams/new", label: "Team", icon: "shield", words: "add new club" },
  { href: "/admin/competitions/new", label: "Competition", icon: "trophy", words: "add new league cup" },
  { href: "/admin/news/new", label: "News story", icon: "news", words: "write article report" },
  { href: "/admin/media/new", label: "Media post", icon: "image", words: "upload photo video" },
];

const ITEMS = NAV.flatMap((g) => g.items);
/** Addresses that sit outside their menu item's own path. */
const HOME_OF: Record<string, string> = { "/admin/screening": "/admin/players" };

/** The one menu item a page belongs to: the longest address that contains it. */
export function activeHref(pathname: string): string | null {
  const path = HOME_OF[pathname] ?? pathname;
  let best: string | null = null;
  for (const { href } of ITEMS) {
    const hit = href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
    if (hit && href.length > (best?.length ?? 0)) best = href;
  }
  return best;
}

const UUID = /^[0-9a-f-]{36}$/i;
const LAST: Record<string, string> = {
  new: "New", import: "From a message or poster", results: "Missing results", scorers: "Missing scorers", break: "Postpone & reschedule",
  "round-up": "Round-up graphic", photos: "Photos & consent", screening: "Past screening", reps: "Media representatives", windows: "Registration windows",
  league: "Prediction League", content: "Matchday content", lineup: "Line-up", graphics: "Graphics", preview: "Preview",
};
const RECORD: Record<string, string> = {
  matches: "Match", players: "Player", teams: "Team", competitions: "Competition", news: "Story", media: "Post", announcements: "Card",
  staff: "Staff member", applications: "Application", registrations: "Registration", windows: "Window",
};

/** Where you are: menu group, page, then the record or job inside it. */
export function crumbs(pathname: string): { label: string; href?: string }[] {
  const home = activeHref(pathname);
  if (!home) return [{ label: "Admin", href: "/admin" }];
  const group = NAV.find((g) => g.items.some((i) => i.href === home))!;
  const item = group.items.find((i) => i.href === home)!;
  const out: { label: string; href?: string }[] = [];
  if (group.heading && group.heading !== item.label) out.push({ label: group.heading });
  out.push({ label: item.label, href: home });
  if (HOME_OF[pathname]) return [...out, { label: LAST[pathname.split("/").pop()!] }];
  const parts = pathname.slice(home.length).split("/").filter(Boolean);
  let parent = home.split("/").pop()!;
  let href = home;
  for (const part of parts) {
    href += `/${part}`;
    if (UUID.test(part)) out.push({ label: RECORD[parent] ?? "Record", href });
    // Not a page of its own: /lineup needs /home or /away after it.
    else if (LAST[part]) out.push(part === "lineup" ? { label: LAST[part] } : { label: LAST[part], href });
    parent = part;
  }
  delete out[out.length - 1].href;
  return out;
}

/** Pages and create actions that match what was typed (command palette). */
export function findPages(q: string): (NavItem & { kind: "page" | "create" })[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const all = [
    ...CREATE.map((i) => ({ ...i, label: `New ${i.label.charAt(0).toLowerCase()}${i.label.slice(1)}`, kind: "create" as const })),
    ...ITEMS.map((i) => ({ ...i, kind: "page" as const })),
    ...[...FIXTURE_TABS.slice(1), ...PLAYER_TABS.slice(1), ...MEDIA_TABS.slice(1), ...REGISTRATION_TABS.slice(1), ...FAN_TABS.slice(1)]
      .filter((t) => !ITEMS.some((i) => i.href === t.href))
      .map((t) => ({ ...t, icon: "chevron" as const, kind: "page" as const, words: undefined })),
  ];
  if (!terms.length) return all.filter((i) => i.kind === "create").slice(0, 4).concat(all.filter((i) => i.kind === "page").slice(0, 6) as never);
  const score = (i: (typeof all)[number]) => {
    const label = i.label.toLowerCase();
    const hay = `${label} ${i.words ?? ""}`;
    if (!terms.every((t) => hay.includes(t))) return 0;
    return (label.startsWith(terms[0]) ? 4 : 0) + (terms.every((t) => label.includes(t)) ? 2 : 0) + 1;
  };
  return all.map((i) => [score(i), i] as const).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 7).map(([, i]) => i);
}
