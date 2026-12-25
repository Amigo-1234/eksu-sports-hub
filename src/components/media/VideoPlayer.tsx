"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { videoProvider } from "@/lib/media/core";
import { useAutoplay } from "./autoplay";

/** Stops whichever video is playing now. One slot, so two can never play together. */
let stopCurrent: (() => void) | null = null;

/** How long a video must stay in the middle of the screen before a preview starts. */
const DWELL_MS = 1200;

/**
 * Video with a light start: only a thumbnail and a play button until it is
 * played, then the provider's player (YouTube, privacy-enhanced domain).
 *
 * - One at a time: starting a video closes the one already playing.
 * - Out of sight, off: when it leaves the screen the player is removed, which
 *   frees its memory and always stops the sound. Playing it again continues
 *   from where it stopped, when the provider reported a position.
 * - `preview`: silent autoplay in the feed, only where useAutoplay allows it.
 */
export function VideoPlayer({
  provider,
  videoId,
  title,
  priority = false,
  preview = false,
  className = "rounded-card",
}: {
  provider: string | null;
  videoId: string;
  title: string;
  priority?: boolean;
  preview?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [mode, setMode] = useState<"idle" | "sound" | "preview">("idle");
  const [startAt, setStartAt] = useState(0);
  const position = useRef(0);
  const autoplay = useAutoplay() && preview;
  const p = videoProvider(provider ?? "youtube");

  const stop = useCallback(() => {
    setStartAt(position.current);
    setMode("idle");
  }, []);

  const start = (next: "sound" | "preview") => {
    if (stopCurrent && stopCurrent !== stop) stopCurrent();
    stopCurrent = stop;
    setMode(next);
  };

  useEffect(
    () => () => {
      if (stopCurrent === stop) stopCurrent = null;
    },
    [stop],
  );

  // Playing: watch for leaving the screen, and note the position the player reports.
  useEffect(() => {
    if (mode === "idle") return;
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting || document.fullscreenElement) return;
      if (stopCurrent === stop) stopCurrent = null;
      stop();
    });
    io.observe(el);
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== "string") return;
      try {
        const t = JSON.parse(e.data)?.info?.currentTime;
        if (typeof t === "number" && Number.isFinite(t)) position.current = t;
      } catch {
        /* not a player message */
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      io.disconnect();
      window.removeEventListener("message", onMessage);
    };
  }, [mode, stop]);

  // Silent preview: only after the video has settled in view and nothing else is playing.
  useEffect(() => {
    if (!autoplay || mode !== "idle") return;
    const el = box.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (!e.isIntersecting) return;
        timer = setTimeout(() => {
          if (stopCurrent || document.visibilityState !== "visible") return;
          stopCurrent = stop;
          setMode("preview");
        }, DWELL_MS);
      },
      { threshold: 0.8 },
    );
    io.observe(el);
    return () => {
      clearTimeout(timer);
      io.disconnect();
    };
  }, [autoplay, mode, stop]);

  if (!p) return null;
  return (
    <div ref={box} className={`relative aspect-video w-full overflow-hidden bg-black ${className}`}>
      {mode !== "idle" ? (
        <iframe
          ref={frame}
          src={p.embedUrl(videoId, { start: startAt, muted: mode === "preview" })}
          title={title}
          className="absolute inset-0 size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          // Asks the player to report its position (see onMessage above).
          onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: videoId }), "https://www.youtube-nocookie.com")}
        />
      ) : (
        <PlayCover title={title} onPlay={() => start("sound")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- provider thumbnail, served by the provider's CDN */}
          <img src={p.thumbnail(videoId)} alt="" width={480} height={360} className="size-full object-cover" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" />
        </PlayCover>
      )}
    </div>
  );
}

/** Cover image with a play button: all that loads until someone wants the video. */
function PlayCover({ title, onPlay, children }: { title: string; onPlay: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onPlay} className="group absolute inset-0 size-full focus-visible:-outline-offset-4" aria-label={`Play video: ${title}`}>
      {children}
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-16 place-items-center rounded-full bg-black/70 ring-2 ring-white/80 transition-colors group-hover:bg-brand-700">
          <svg viewBox="0 0 24 24" className="ml-1 size-7 fill-white" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      </span>
    </button>
  );
}

/**
 * A video file served from our storage CDN (short clips posted by EKSU Sports
 * Hub). Nothing but the cover image loads before play, and it never starts by
 * itself: every view is our bandwidth. The browser's own player streams it in
 * ranges, so a viewer who stops early has not downloaded the rest.
 *
 * play() is called inside the tap itself; iPhone Safari refuses sound otherwise.
 */
export function FileVideo({
  video,
  poster,
  title,
  priority = false,
  className = "rounded-card",
}: {
  video: { src: string; width: number; height: number };
  poster: { src: string; alt: string } | null;
  title: string;
  priority?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  const stop = useCallback(() => ref.current?.pause(), []);
  const claim = () => {
    if (stopCurrent && stopCurrent !== stop) stopCurrent();
    stopCurrent = stop;
  };
  const play = () => {
    setStarted(true);
    setFailed(false);
    claim();
    ref.current?.play().catch(() => {
      /* the player's own controls are visible: the visitor can press play there */
    });
  };

  useEffect(
    () => () => {
      if (stopCurrent === stop) stopCurrent = null;
    },
    [stop],
  );

  // Out of sight: pause (not in full screen or picture-in-picture, where it is still being watched).
  useEffect(() => {
    const el = ref.current;
    if (!started || !el) return;
    const io = new IntersectionObserver(([e]) => {
      const fullscreen = document.fullscreenElement || document.pictureInPictureElement || (el as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }).webkitDisplayingFullscreen;
      if (!e.isIntersecting && !fullscreen) el.pause();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [started]);

  // Phone-shot videos keep their upright shape, up to 4:5 (the rest is black bars, never cropped).
  const ratio = Math.min(1.91, Math.max(0.8, video.width / video.height));
  return (
    <div className={`relative w-full overflow-hidden bg-black ${className}`} style={{ aspectRatio: ratio }}>
      <video
        ref={ref}
        src={video.src}
        title={title}
        preload="none"
        playsInline
        controls={started}
        onPlay={claim}
        onError={() => started && setFailed(true)}
        className="absolute inset-0 size-full object-contain"
      />
      {!started && (
        <PlayCover title={title} onPlay={play}>
          {poster && (
            <Image src={poster.src} alt="" fill priority={priority} sizes="(min-width: 768px) 40rem, 100vw" unoptimized={!/\/object\/public\//.test(poster.src)} className="object-contain" />
          )}
        </PlayCover>
      )}
      {failed && (
        <p role="alert" className="absolute inset-x-0 top-0 bg-black/80 px-4 py-3 text-center text-sm font-semibold text-white">
          The video did not load. Check your connection and press play again.
        </p>
      )}
    </div>
  );
}
