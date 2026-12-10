"use client";

import { useEffect, useState } from "react";

/** "Opens in 3d 4h" / "Closes in 5h 12m". Starts from server time so the first render matches. */
export function WindowCountdown({ target, serverNow, verb }: { target: string; serverNow: number; verb: "Opens" | "Closes" | "Kicks off" }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const t = setInterval(() => setNow(Date.now() + offset), 30_000);
    return () => clearInterval(t);
  }, [serverNow]);
  const left = Math.max(0, Date.parse(target) - now);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  if (left === 0) return null;
  return (
    <span role="timer" className="font-bold tabular-nums">
      {verb} in {d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`}
    </span>
  );
}
