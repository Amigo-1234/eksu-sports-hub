/** The back of the player's shirt: jersey name over the number, in the team's colours. */
export function JerseyShirt({ name, number, primary, secondary, className = "" }: { name: string | null; number: number | null; primary: string; secondary: string; className?: string }) {
  const label = (name ?? "").toUpperCase();
  const fit = label.length > 10 ? 9 : label.length > 7 ? 11 : 13;
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={`Shirt: ${label || "no jersey name"}${number != null ? `, number ${number}` : ""}`}>
      <path d="M38 10 L22 16 L4 34 L18 50 L28 42 L28 112 L92 112 L92 42 L102 50 L116 34 L98 16 L82 10 C78 18 70 22 60 22 C50 22 42 18 38 10 Z" fill={primary} stroke={secondary} strokeWidth="3" strokeLinejoin="round" />
      <path d="M38 10 C42 18 50 22 60 22 C70 22 78 18 82 10" fill="none" stroke={secondary} strokeWidth="4" />
      {label && (
        <text x="60" y="44" textAnchor="middle" fontFamily="var(--font-display), 'Barlow Condensed', sans-serif" fontWeight="800" fontSize={fit} letterSpacing="1" fill="#fff" stroke="rgba(0,0,0,.35)" strokeWidth="0.6" paintOrder="stroke">
          {label}
        </text>
      )}
      {number != null && (
        <text x="60" y={label ? 90 : 82} textAnchor="middle" fontFamily="var(--font-display), 'Barlow Condensed', sans-serif" fontWeight="800" fontSize="40" fill="#fff" stroke="rgba(0,0,0,.35)" strokeWidth="1" paintOrder="stroke">
          {number}
        </text>
      )}
    </svg>
  );
}
