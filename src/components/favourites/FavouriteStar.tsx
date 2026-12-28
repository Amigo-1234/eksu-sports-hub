"use client";

import { StarIcon } from "@/components/ui/icons";
import { favouriteMatches, favouritePlayers } from "./store";

const STORES = { match: favouriteMatches, player: favouritePlayers };

/** ★ Save a match or player to Favourites (this browser). `name`: what the star is for, read out by screen readers. */
export function FavouriteStar({ kind, id, name, size = 20, className = "" }: { kind: "match" | "player"; id: string; name: string; size?: number; className?: string }) {
  const store = STORES[kind];
  const on = store.useHas(id);
  return (
    <button
      type="button"
      onClick={() => store.toggle(id)}
      aria-pressed={on}
      aria-label={`Favourite: ${name}`}
      className={`grid shrink-0 place-items-center transition-[color,transform] active:scale-90 ${on ? "text-accent-500" : "text-ink-faint hover:text-ink"} ${className}`}
    >
      <StarIcon size={size} filled={on} />
    </button>
  );
}
