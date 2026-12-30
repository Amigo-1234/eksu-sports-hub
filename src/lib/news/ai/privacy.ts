/**
 * What the newsroom may send to Gemini on Google's free plan. Pure, unit-tested
 * (tests/ai-content.test.ts). Replacing names is not enough for stories about
 * one person, about health, police or bereavement, or for photos of people:
 * those are not sent at all. See docs/AI.md, Privacy.
 */
import { sensitiveTopic, wrongWinner, checkWriting, type Mask, type MatchFacts } from "../../ai/content.ts";
import { factsBlock, type AiFacts, type AiRequest } from "./core.ts";

const HAND = "Write it yourself below; everything else in the editor still works.";

/** Why this request cannot be sent on the free plan, or null. */
export function blockedReason(req: AiRequest): string | null {
  if (req.action === "generate" && (req.type === "INTERVIEW" || req.type === "INJURY")) return `${req.type === "INTERVIEW" ? "Interviews are" : "Injury news is"} about one person, and Google's free plan does not allow personal details. ${HAND}`;
  if (req.category === "INTERVIEW") return `Interviews are about one person, and Google's free plan does not allow personal details. ${HAND}`;
  if (req.category === "PLAYER_SPOTLIGHT") return `Spotlights are about one person, and Google's free plan does not allow personal details. Use “Player spotlight” above: it writes from the record without AI.`;
  const text = [req.notes, ...(req.action === "transform" ? [req.current.title, req.current.summary, req.current.body] : [])].join("\n");
  if (sensitiveTopic(text)) return `This mentions health, police or a bereavement. Such details are not sent to Google on the free plan, even without a name. ${HAND}`;
  if (req.action === "generate" && !req.notes.trim() && !req.matchId) return "Photos are not sent to Google on the free plan, because they show people. Say what happened in a sentence, or choose the match.";
  return null;
}

/** Facts, notes and story text with names and contact details hidden. */
export function hideRequest<T extends AiRequest>(req: T, facts: AiFacts, mask: Mask): { req: T; facts: AiFacts } {
  const current = req.action === "transform" ? { current: { title: mask.hide(req.current.title), summary: mask.hide(req.current.summary), body: mask.hide(req.current.body) } } : {};
  return {
    req: { ...req, notes: mask.hide(req.notes), ...current },
    facts: { ...facts, players: facts.players.map(mask.hide), ...(facts.match ? { match: { ...facts.match, events: facts.match.events.map(mask.hide) } } : {}) },
  };
}

/** Points in a draft that the record does not support, for "Check before publishing". */
export function draftWarnings(text: string, facts: AiFacts, notes: string, m?: MatchFacts): string[] {
  const winner = m ? wrongWinner(text, m) : null;
  return [...(winner ? [`Compare the result with the record: ${winner.replace(/^it /, "the draft may have ")}.`] : []), ...checkWriting(text, `${factsBlock(facts)}\n${notes}`).check];
}
