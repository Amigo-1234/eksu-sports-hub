"use client";

import { useState } from "react";
import { videoProvider } from "@/lib/media/core";

/**
 * Lightweight embed: shows the thumbnail and a play button; the provider's
 * player (an iframe with its scripts) loads only when the visitor presses
 * play. Uses YouTube's privacy-enhanced domain. Responsive 16:9, fullscreen.
 */
export function VideoPlayer({ provider, videoId, title, priority = false }: { provider: string | null; videoId: string; title: string; priority?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const p = videoProvider(provider ?? "youtube");
  if (!p) return null;
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-card bg-black">
      {playing ? (
        <iframe
          src={p.embedUrl(videoId)}
          title={title}
          className="absolute inset-0 size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 size-full" aria-label={`Play video: ${title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- provider thumbnail, served by the provider's CDN */}
          <img
            src={p.thumbnail(videoId)}
            alt=""
            className="size-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
            loading={priority ? "eager" : "lazy"}
            decoding="async"
          />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-black/70 ring-2 ring-white/80 transition-transform group-hover:scale-105 sm:size-20">
              <svg viewBox="0 0 24 24" className="ml-1 size-7 fill-white sm:size-8" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
