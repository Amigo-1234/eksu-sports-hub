/** Animated light sweep over the EKSU header stripe (gold → burgundy → emerald). TEMPORARY. */
export function FestiveRibbon() {
  return (
    <div aria-hidden="true" className="xmas-ribbon pointer-events-none absolute inset-x-0 top-0 h-[var(--header-stripe)]">
      <style>{`
        .xmas-ribbon {
          background: linear-gradient(90deg, #f29b0c, #ffe08a 12%, #f29b0c 22%, #761530 38%, #a8284a 50%, #1f8a5b 64%, #761530 78%, #f29b0c 90%, #ffe08a);
          background-size: 200% 100%;
          animation: xmas-ribbon 9s linear infinite;
          box-shadow: 0 0 8px rgba(242, 155, 12, 0.45);
        }
        @keyframes xmas-ribbon { from { background-position: 0 0; } to { background-position: -200% 0; } }
        @media (prefers-reduced-motion: reduce) { .xmas-ribbon { animation: none; } }
      `}</style>
    </div>
  );
}
