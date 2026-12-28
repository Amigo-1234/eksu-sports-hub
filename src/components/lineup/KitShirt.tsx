import type { Kit } from "@/lib/colors";

/*
 * One flat football shirt with the squad number, for the line-up pitch and
 * lists. Decorative: the player's name and number are in the text beside it.
 * To show player photos later, this is the one place to swap.
 */
export function KitShirt({ kit, number, size = 40, className = "" }: { kit: Kit; number?: number | null; size?: number; className?: string }) {
  return (
    <svg width={size} height={size * 0.92} viewBox="0 0 50 46" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      {/* body and sleeves */}
      <path
        d="M17.5 2.5 9 5.6 1.6 15.8l7.6 6 3.3-3.4V42a2 2 0 0 0 2 2h21a2 2 0 0 0 2-2V18.4l3.3 3.4 7.6-6L41 5.6 32.5 2.5C31.2 5.8 28.4 7.4 25 7.4s-6.2-1.6-7.5-4.9Z"
        fill={kit.body}
      />
      {/* soft fold on one side, for depth */}
      <path d="M37.5 18.4V42a2 2 0 0 1-2 2h-5.3c3-7.8 4.4-16.3 4.3-25.6L41 5.6l7.4 10.2-7.6 6Z" fill="#000" opacity=".13" />
      {/* cuffs and collar */}
      <path d="M1.6 15.8 3.4 13.3l7.7 6-1.9 2.5ZM48.4 15.8l-1.8-2.5-7.7 6 1.9 2.5Z" fill={kit.trim} />
      <path d="M17.5 2.5C18.8 5.8 21.6 7.4 25 7.4s6.2-1.6 7.5-4.9" fill="none" stroke={kit.trim} strokeWidth="2.4" strokeLinecap="round" />
      {/* outline keeps the shirt visible on grass and on cards, whatever its colour */}
      <path
        d="M17.5 2.5 9 5.6 1.6 15.8l7.6 6 3.3-3.4V42a2 2 0 0 0 2 2h21a2 2 0 0 0 2-2V18.4l3.3 3.4 7.6-6L41 5.6 32.5 2.5"
        fill="none"
        stroke="#fff"
        strokeOpacity=".55"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {number != null && (
        <text x="25" y="33.5" textAnchor="middle" fontSize="20" fontWeight="800" fontFamily="var(--font-display)" fill={kit.number} style={{ fontVariantNumeric: "tabular-nums" }}>
          {number}
        </text>
      )}
    </svg>
  );
}
