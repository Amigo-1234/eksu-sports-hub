import type { ComponentType, SVGProps } from "react";
import {
  BallIcon,
  CalendarIcon,
  ChartIcon,
  DownloadIcon,
  HomeIcon,
  LiveIcon,
  MediaIcon,
  NewsIcon,
  ResultsIcon,
  ShirtIcon,
  StarIcon,
  TableIcon,
  TrophyIcon,
} from "@/components/ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  /** false = not in the desktop header (still linked from the footer or as a button). */
  inHeader?: boolean;
  /** Bottom bar only: other sections this tab stands for (e.g. Matches also covers Live). */
  alsoActive?: string[];
}

/** Desktop header. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/live", label: "Live", icon: LiveIcon },
  { href: "/fixtures", label: "Fixtures", icon: CalendarIcon },
  { href: "/results", label: "Results", icon: ResultsIcon },
  { href: "/table", label: "Table", icon: TableIcon },
  { href: "/competitions", label: "Leagues", icon: TrophyIcon },
  { href: "/news", label: "News", icon: NewsIcon },
  { href: "/media", label: "Media", icon: MediaIcon },
  { href: "/predictions", label: "Predict", icon: ChartIcon },
  { href: "/install", label: "Get the app", icon: DownloadIcon, inHeader: false },
  { href: "/register", label: "Register", icon: ShirtIcon, inHeader: false },
];

/** Floating bar on phones and tablets: five tabs, Favourites in the middle. */
export const BOTTOM_NAV: NavItem[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/matches", label: "Matches", icon: BallIcon, alsoActive: ["/live", "/fixtures", "/results"] },
  { href: "/favourites", label: "Favourites", icon: StarIcon },
  { href: "/news", label: "News", icon: NewsIcon, alsoActive: ["/media"] },
  { href: "/competitions", label: "Leagues", icon: TrophyIcon, alsoActive: ["/table"] },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
