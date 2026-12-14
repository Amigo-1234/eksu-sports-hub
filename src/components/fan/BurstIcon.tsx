import { BallIcon, FlameIcon, LaughIcon, SadIcon, ThumbsUpIcon, WowIcon } from "@/components/ui/icons";
import type { BurstEmoji } from "@/lib/fan/types";

const ICONS = { fire: FlameIcon, goal: BallIcon, laugh: LaughIcon, clap: ThumbsUpIcon, shock: WowIcon, cry: SadIcon } as const;
const TONE: Record<BurstEmoji, string> = {
  fire: "text-[#d9480f]",
  goal: "text-brand-fg",
  laugh: "text-accent-700",
  clap: "text-win",
  shock: "text-[#5b6bd6]",
  cry: "text-ink-muted",
};

/** Line icon for a Fan Zone reaction (stored keys stay the same: fire, goal, laugh, clap, shock, cry). */
export function BurstIcon({ kind, size = 18, className = "" }: { kind: BurstEmoji; size?: number; className?: string }) {
  const Icon = ICONS[kind];
  return <Icon size={size} className={`${TONE[kind]} ${className}`} />;
}
