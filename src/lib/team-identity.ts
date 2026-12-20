/**
 * Verified public identity details for specific teams: preferred name variants
 * people search for, and facts the club has confirmed. Only add what the club or
 * its records confirm; never invent founding years, coaches or honours.
 */
export interface TeamIdentity {
  /** Other names people use for the team (shown as "Also known as" and in structured data). */
  aliases: string[];
  /** The institution the team belongs to. */
  institution?: { name: string; shortName: string; place: string; url: string };
  /** Motto printed on the official crest. */
  motto?: string;
  /** Old or short addresses that must redirect to the team page. */
  slugAliases?: string[];
}

export const EKSU = { name: "Ekiti State University", shortName: "EKSU", place: "Ado-Ekiti, Ekiti State, Nigeria", url: "https://eksu.edu.ng" };

export const GALACTICOS_ID = "ad5919a6-4531-49cd-8513-ab4a75826a54";

export const TEAM_IDENTITY: Record<string, TeamIdentity> = {
  [GALACTICOS_ID]: {
    aliases: ["EKSU Galacticos", "EKSU Galacticos FA", "EKSU Galacticos FC", "Ekiti State University Galacticos", "Galacticos EKSU"],
    institution: EKSU,
    motto: "Together We Prosper",
    slugAliases: ["eksu-galacticos-fc", "eksu-galacticos", "galacticos", "eksu-galacticos-fa"],
  },
};

export const identityOf = (teamId: string): TeamIdentity | undefined => TEAM_IDENTITY[teamId];

/** Team id for an alias address (old slug, short name), if any. */
export function teamIdForSlugAlias(slug: string): string | undefined {
  const s = slug.toLowerCase();
  for (const [id, t] of Object.entries(TEAM_IDENTITY)) if (t.slugAliases?.includes(s)) return id;
  return undefined;
}
