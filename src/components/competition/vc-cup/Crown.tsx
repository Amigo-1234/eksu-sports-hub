export function Crown({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 44" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id="vc-crown" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset=".5" stopColor="#e9b949" />
          <stop offset="1" stopColor="#a8761c" />
        </linearGradient>
      </defs>
      <path d="M4 14 L18 26 L32 4 L46 26 L60 14 L54 38 H10 Z" fill="url(#vc-crown)" />
      <rect x="10" y="38" width="44" height="5" rx="1.5" fill="url(#vc-crown)" />
      <circle cx="4" cy="12" r="3.2" fill="url(#vc-crown)" />
      <circle cx="32" cy="3.4" r="3.2" fill="url(#vc-crown)" />
      <circle cx="60" cy="12" r="3.2" fill="url(#vc-crown)" />
    </svg>
  );
}
