/** A string of twinkling lights hanging under the header. Decorative only. TEMPORARY. */
const COLORS = ["#e53950", "#f8b52f", "#27b35a", "#3a9bff", "#f8f1e3"];
const CELLS = 64;

export function ChristmasLights() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full flex h-[18px] overflow-hidden">
      <style>{`
        @keyframes xmas-twinkle { 0%, 100% { opacity: 1; } 45% { opacity: 0.35; } 55% { opacity: 0.35; } }
        .xmas-bulb { animation: xmas-twinkle 2.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .xmas-bulb { animation: none; } }
      `}</style>
      {Array.from({ length: CELLS }, (_, i) => {
        const c = COLORS[i % COLORS.length];
        return (
          <svg key={i} width="34" height="18" viewBox="0 0 34 18" className="shrink-0 overflow-visible">
            <path d="M0 1 Q17 9 34 1" fill="none" stroke="currentColor" strokeWidth="1" className="text-ink-muted/60" />
            <rect x="15" y="4" width="4" height="3" rx="0.8" fill="#5b5f66" />
            <ellipse
              className="xmas-bulb"
              style={{ animationDelay: `${((i * 7) % 13) * 0.2}s`, filter: `drop-shadow(0 0 3px ${c})` }}
              cx="17"
              cy="11"
              rx="3.2"
              ry="4.6"
              fill={c}
            />
          </svg>
        );
      })}
    </div>
  );
}
