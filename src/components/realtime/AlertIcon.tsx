import { AlertIcon as WarnIcon, BallIcon, CardIcon, ClockIcon, FlagIcon, GloveIcon, MedicalIcon, PenaltySpotIcon, ReturnIcon, SwapIcon, WhistleIcon } from "@/components/ui/icons";
import type { AlertIconKey } from "@/lib/live/alerts";

/** Icon for a live match alert. */
export function LiveAlertIcon({ kind, size = 24 }: { kind: AlertIconKey; size?: number }) {
  switch (kind) {
    case "goal":
      return <BallIcon size={size} className="text-win" />;
    case "penalty":
      return <PenaltySpotIcon size={size} className="text-brand-fg" />;
    case "miss":
      return <WarnIcon size={size} className="text-loss" />;
    case "save":
      return <GloveIcon size={size} className="text-brand-fg" />;
    case "red":
      return <CardIcon color="red" size={size} />;
    case "yellow":
      return <CardIcon color="yellow" size={size} />;
    case "sub":
      return <SwapIcon size={size} className="text-brand-fg" />;
    case "injury":
      return <MedicalIcon size={size} className="text-loss" />;
    case "whistle":
      return <WhistleIcon size={size} className="text-win" />;
    case "clock":
      return <ClockIcon size={size} className="text-ink-muted" />;
    case "flag":
      return <FlagIcon size={size} className="text-ink" />;
    case "undo":
      return <ReturnIcon size={size} className="text-ink-muted" />;
  }
}
