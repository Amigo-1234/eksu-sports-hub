import { NAV } from "./nav";

/** Layout choice only (menu width, folded groups): no personal data. Read by the server so the page never jumps. */
export const NAV_COOKIE = "admin_nav";
export interface NavState {
  mini: boolean;
  closed: string[];
}
/** Folded until someone opens them: rarely needed day to day. */
const QUIET = ["fans", "management"];
export function readNavState(raw: string | undefined): NavState {
  if (!raw) return { mini: false, closed: QUIET };
  const [mini = "", closed = ""] = (raw ?? "").split("|");
  return { mini: mini === "mini", closed: closed.split(",").filter((k) => NAV.some((g) => g.key === k)) };
}
