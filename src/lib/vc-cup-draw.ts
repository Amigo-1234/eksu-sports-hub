/** VC Cup 2026/2027 official group-stage draw (as announced). Names match the draw exactly. */
export const VC_CUP_GROUPS: { name: string; teams: string[] }[] = [
  { name: "Group A", teams: ["Faculty of Arts", "Faculty of Engineering", "Faculty of Pharmacy", "Faculty of Education"] },
  { name: "Group B", teams: ["Faculty of Social Sciences", "Faculty of Basic Medical Sciences", "Faculty of Management Sciences", "Faculty of Physical Sciences"] },
  { name: "Group C", teams: ["Faculty of Law", "Faculty of Multidisciplinary Studies", "Faculty of Life Sciences"] },
  { name: "Group D", teams: ["Faculty of Clinical Sciences", "Faculty of Agriculture", "Directorate of Part-Time Studies"] },
];

/** "Faculty of Arts" → { prefix: "Faculty of", short: "Arts" } */
export function splitFacultyName(name: string): { prefix: string; short: string } {
  const m = /^(Faculty of|Directorate of)\s+(.+)$/.exec(name);
  return m ? { prefix: m[1], short: m[2] } : { prefix: "", short: name };
}

/** Site team names that stand for each draw name. */
export function drawTeamAliases(name: string): string[] {
  const { short } = splitFacultyName(name);
  return name === "Directorate of Part-Time Studies" ? [name, "Part-Time Studies"] : [short, name];
}
