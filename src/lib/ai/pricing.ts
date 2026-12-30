/**
 * What Gemini would cost. Pure, unit-tested (tests/ai-import.test.ts).
 * US dollars per million tokens, standard paid tier, from Google's price page
 * on 30 Dec 2026. On the free tier nothing is charged: these are estimates.
 */
export type AiAction = "generate" | "transform" | "fixtures" | "squad" | "caption" | "announcement" | "spotlight";
export const ACTION_LABEL: Record<AiAction, string> = {
  generate: "News drafts and match reports",
  transform: "News rewrites",
  fixtures: "Fixtures read from a picture",
  squad: "Team lists read from a photo",
  caption: "Captions and video descriptions",
  announcement: "Announcement wording",
  spotlight: "Player spotlights",
};

const PRICES: Record<string, { from: string; input: number; output: number }[]> = {
  // Google's introductory price ends on 31 Dec 2026.
  "gemini-3.8-flash": [
    { from: "2027-01-01", input: 1.5, output: 7.5 },
    { from: "", input: 0.75, output: 3.75 },
  ],
  "gemini-3.5-flash-lite": [{ from: "", input: 0.3, output: 2.5 }],
  "gemini-3.1-flash-lite": [{ from: "", input: 0.25, output: 1.5 }],
};

/** Estimated US dollars for one request; null when the model's price is not known here. */
export function estimateUsd(model: string, inputTokens: number, outputTokens: number, at: string): number | null {
  const p = PRICES[model]?.find((x) => at.slice(0, 10) >= x.from);
  return p ? (inputTokens * p.input + outputTokens * p.output) / 1e6 : null;
}

export interface UsageRow {
  created_at: string;
  action: string;
  model: string;
  mock: boolean;
  ok: boolean;
  input_tokens: number | null;
  output_tokens: number | null;
}
export interface UsageLine {
  action: string;
  label: string;
  requests: number;
  failed: number;
  usd: number;
}

/** Requests and estimated cost per kind of work; `unpriced` counts answers whose cost is unknown. */
export function summariseUsage(rows: UsageRow[]): { lines: UsageLine[]; requests: number; usd: number; unpriced: number } {
  const by = new Map<string, UsageLine>();
  let unpriced = 0;
  for (const r of rows) {
    if (r.mock) continue;
    const line = by.get(r.action) ?? { action: r.action, label: ACTION_LABEL[r.action as AiAction] ?? r.action, requests: 0, failed: 0, usd: 0 };
    line.requests++;
    if (!r.ok) line.failed++;
    const usd = r.input_tokens == null ? null : estimateUsd(r.model, r.input_tokens, r.output_tokens ?? 0, r.created_at);
    if (usd != null) line.usd += usd;
    else if (r.ok) unpriced++;
    by.set(r.action, line);
  }
  const lines = [...by.values()].sort((a, b) => b.requests - a.requests);
  return { lines, requests: lines.reduce((n, l) => n + l.requests, 0), usd: lines.reduce((n, l) => n + l.usd, 0), unpriced };
}
