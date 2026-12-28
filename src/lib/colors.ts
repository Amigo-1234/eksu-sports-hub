/** Small colour helpers for drawing with team colours (hex strings). Pure, no dependencies. */

type RGB = [number, number, number];

function rgb(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

const toHex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** WCAG relative luminance, 0 (black) to 1 (white). Unreadable values count as mid grey. */
export function luminance(hex: string): number {
  const c = rgb(hex);
  if (!c) return 0.2;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The preferred colour when it can be read on the background, else black or white. */
export function readableOn(background: string, preferred: string, min = 3.5): string {
  if (contrast(background, preferred) >= min) return preferred;
  return contrast(background, "#ffffff") >= contrast(background, "#111111") ? "#ffffff" : "#111111";
}

const BLACK: RGB = [13, 14, 17];

/** A team colour darkened until light text stays readable over it (scoreboard glow). */
export function glow(hex: string, maxLuminance = 0.07): string {
  const c = rgb(hex) ?? [60, 60, 66];
  for (let k = 1; k > 0; k -= 0.05) {
    const mixed = toHex(c.map((v, i) => v * k + BLACK[i] * (1 - k)) as RGB);
    if (luminance(mixed) <= maxLuminance) return mixed;
  }
  return toHex(BLACK);
}

export interface Kit {
  body: string;
  trim: string;
  number: string;
}

/** Outfield shirt in the team's own colours. */
export function teamKit(colors: { primary: string; secondary: string }): Kit {
  return { body: colors.primary, trim: colors.secondary, number: readableOn(colors.primary, colors.secondary) };
}

/**
 * Goalkeeper shirt: gold, so the keeper stands out; sky blue for teams that
 * already play in a light, warm colour. A drawing convention, not a real kit.
 */
export function keeperKit(colors: { primary: string }): Kit {
  const c = rgb(colors.primary);
  const goldish = c ? c[0] > 180 && c[1] > 120 && c[2] < 120 : false;
  return goldish ? { body: "#38bdf8", trim: "#0c2f45", number: "#0c2f45" } : { body: "#f8b52f", trim: "#2b1a02", number: "#2b1a02" };
}
