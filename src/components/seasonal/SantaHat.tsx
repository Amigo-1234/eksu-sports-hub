/** Small Santa hat perched on the "Sports" wordmark (not on the crest). TEMPORARY. */
export function SantaHat({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 34" className={`pointer-events-none ${className}`}>
      <path d="M6 26 C9 12 17 4 28 5 C33 6 36 11 37 17 C32 13 27 13 24 15 C22 19 21 23 21 26 Z" fill="#d62839" />
      <path d="M24 15 C27 13 32 13 37 17" fill="none" stroke="#a51d2d" strokeWidth="1.2" />
      <rect x="3" y="24" width="22" height="7" rx="3.5" fill="#f5f5f5" />
      <circle cx="37" cy="19" r="3.6" fill="#f5f5f5" />
    </svg>
  );
}
