import { SITE_NAME } from "../seo.ts";

/** Who a media post comes from: the platform itself, or a team through its approved representative. */
export type Publisher = "PLATFORM" | "TEAM";

/**
 * EKSU Sports Hub's own publishing profile inside the Media Centre. Only
 * administrators can post as it (enforced by media_save in Postgres).
 */
export const PLATFORM_PUBLISHER = {
  name: SITE_NAME,
  type: "Official Platform Publisher",
  path: "/media/publishers/eksu-sports-hub",
  logo: "/brand/eksu-crest-192.png",
  description:
    "Official sports coverage from Ekiti State University, featuring live scores, football news, match highlights, player interviews and competition media.",
} as const;
