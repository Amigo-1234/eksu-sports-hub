export interface NavItem {
  href: string;
  label: string;
  icon: "dashboard" | "trophy" | "calendar" | "shield" | "shirt" | "users" | "clipboard" | "live" | "table" | "log" | "settings" | "season" | "building" | "pin" | "check" | "squad" | "inbox" | "news";
}

export const NAV: { heading?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/admin", label: "Dashboard", icon: "dashboard" },
      { href: "/admin/live", label: "Live Matches", icon: "live" },
    ],
  },
  {
    heading: "Match day",
    items: [
      { href: "/admin/matchday", label: "Matchday Control", icon: "check" },
      { href: "/admin/matches", label: "Fixtures / Matches", icon: "calendar" },
      { href: "/admin/assignments", label: "Assignments", icon: "clipboard" },
      { href: "/admin/standings", label: "Standings", icon: "table" },
      { href: "/admin/news", label: "Sports News", icon: "news" },
      { href: "/admin/media", label: "Media Centre", icon: "inbox" },
      { href: "/admin/announcements", label: "Announcement Cards", icon: "news" },
    ],
  },
  {
    heading: "Structure",
    items: [
      { href: "/admin/competitions", label: "Competitions", icon: "trophy" },
      { href: "/admin/teams", label: "Teams", icon: "shield" },
      { href: "/admin/registrations", label: "Registrations", icon: "inbox" },
      { href: "/admin/players", label: "Players", icon: "shirt" },
      // Screening is switched off (setting `screening_required`); /admin/screening still opens for history.
      { href: "/admin/squads", label: "Squads", icon: "squad" },
      { href: "/admin/seasons", label: "Seasons", icon: "season" },
      { href: "/admin/faculties", label: "Faculties & Departments", icon: "building" },
      { href: "/admin/venues", label: "Venues", icon: "pin" },
    ],
  },
  {
    heading: "People & records",
    items: [
      { href: "/admin/staff", label: "Staff & Operators", icon: "users" },
      { href: "/admin/applications", label: "Operator Applications", icon: "inbox" },
      { href: "/admin/visitors", label: "Site Visitors", icon: "users" },
      { href: "/admin/seo", label: "SEO", icon: "log" },
      { href: "/admin/fan-zone", label: "Fan Zone", icon: "inbox" },
      { href: "/admin/audit", label: "Audit Log", icon: "log" },
      { href: "/admin/settings", label: "Settings", icon: "settings" },
    ],
  },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}
