"use client";

import { useSyncExternalStore } from "react";

/*
 * Favourites kept in this browser (no account): lists of ids in localStorage,
 * shared by every star on the page and between tabs.
 */

const EMPTY: string[] = [];

export interface IdStore {
  toggle: (id: string) => void;
  useIds: () => string[];
  useHas: (id: string) => boolean;
}

/** `keep`: which end survives when the list is full ("first": new ones are refused, "last": the oldest drops out). */
export function createIdStore(key: string, max: number, keep: "first" | "last"): IdStore {
  let cache: string[] | null = null;
  const listeners = new Set<() => void>();
  const trim = (ids: string[]) => (keep === "first" ? ids.slice(0, max) : ids.slice(-max));

  function read(): string[] {
    if (cache) return cache;
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? "[]");
      cache = Array.isArray(v) ? trim(v.filter((x): x is string => typeof x === "string")) : [];
    } catch {
      cache = [];
    }
    return cache;
  }

  function subscribe(cb: () => void) {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        cache = null;
        cb();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  }

  return {
    toggle(id) {
      const ids = read();
      cache = trim(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
      try {
        localStorage.setItem(key, JSON.stringify(cache));
      } catch {
        /* private mode: keeps working for this visit */
      }
      listeners.forEach((l) => l());
    },
    useIds: () => useSyncExternalStore(subscribe, read, () => EMPTY),
    useHas: (id) => useSyncExternalStore(subscribe, () => read().includes(id), () => false),
  };
}

export const MAX_FAVOURITE_MATCHES = 30;
export const MAX_FAVOURITE_PLAYERS = 40;

export const favouriteMatches = createIdStore("eksu-fav-matches-v1", MAX_FAVOURITE_MATCHES, "last");
export const favouritePlayers = createIdStore("eksu-fav-players-v1", MAX_FAVOURITE_PLAYERS, "last");
