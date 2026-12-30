/** The message that asks a player for a photo and permission. Pure, tested (tests/scorers.test.ts). */
export function photoRequest(player: string | null, team: string): string {
  return [
    `Hello${player ? ` ${player}` : ""}. EKSU Sports Hub would like to show your photo in ${team} match graphics: line-ups, top scorers and player of the match. We share them on our website and social media pages.`,
    "If you agree, please reply “I agree to my photo being used” and send one clear photo of yourself.",
    "If you are under 18, please ask a parent or guardian to reply for you.",
    "It is your choice. You can change your mind at any time: we will delete the photo and stop using it. We cannot take back graphics that people have already shared.",
  ].join("\n\n");
}
