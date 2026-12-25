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
 * Hub), shown the way phones show them: edge to edge, tap to play or pause,
 * with sound, seek and full screen on the picture.
 *
 * Nothing but the cover image loads before play, and it never starts by itself:
 * every view is our bandwidth. The browser streams it in ranges, so a viewer
 * who stops early has not downloaded the rest. play() is called inside the tap
 * itself; iPhone Safari refuses sound otherwise.
 *
 * `fit="feed"` trims the top and bottom of very tall videos a little (at most
 * 2:3) so a post fits on one screen; `fit="full"` never crops. Full screen
 * always shows the whole picture.
 */
export function FileVideo({
  video,
  poster,
  title,
  priority = false,
  fit = "full",
  className = "rounded-card",
}: {
  video: { src: string; width: number; height: number };
  poster: { src: string; thumb?: string; alt: string } | null;
  title: string;
  priority?: boolean;
  fit?: "feed" | "full";
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [native, setNative] = useState(false);
  const [progress, setProgress] = useState(0);

  const stop = useCallback(() => ref.current?.pause(), []);
  const claim = () => {
    if (stopCurrent && stopCurrent !== stop) stopCurrent();
    stopCurrent = stop;
  };
  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (started && !el.paused) return el.pause();
    if (failed) el.load();
    setStarted(true);
    setFailed(false);
    setWaiting(true);
    claim();
    el.play().catch(() => setWaiting(false)); // the play button is showing again: the visitor can retry
  };
  const fullscreen = () => {
    const el = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => {});
    else el?.webkitEnterFullscreen?.(); // iPhone
  };

  useEffect(
    () => () => {
      if (stopCurrent === stop) stopCurrent = null;
    },
    [stop],
  );

  // The browser's own controls in full screen, ours on the page.
  useEffect(() => {
    const change = () => setNative(document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  // Out of sight: pause (not in full screen or picture-in-picture, where it is still being watched).
  useEffect(() => {
    const el = ref.current;
    if (!started || !el) return;
    const io = new IntersectionObserver(([e]) => {
      const elsewhere = document.fullscreenElement || document.pictureInPictureElement || (el as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }).webkitDisplayingFullscreen;
      if (!e.isIntersecting && !elsewhere) el.pause();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [started]);

  const natural = video.width / video.height;
  const ratio = Math.min(1.91, Math.max(fit === "feed" ? 2 / 3 : 9 / 16, natural));
  // Only a slight trim is acceptable; anything narrower than 9:16 keeps its bars.
  const object = natural >= 0.55 && natural < ratio && !native ? "object-cover" : "object-contain";
  const isPublic = poster && /\/object\/public\//.test(poster.src);
  const round = "grid size-11 place-items-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-white";
  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      {/* Computers: an upright video is narrower than the post, so its own cover, blurred, fills the sides. */}
      {ratio < 1 && poster && <div aria-hidden="true" className="absolute inset-0 hidden scale-125 bg-cover bg-center opacity-50 blur-2xl sm:block" style={{ backgroundImage: `url("${poster.thumb ?? poster.src}")` }} />}
      <div className="relative mx-auto w-full overflow-hidden sm:w-[min(100%,calc(76svh*var(--ratio)))]" style={{ aspectRatio: ratio, "--ratio": ratio } as React.CSSProperties}>
        <video
          ref={ref}
          src={video.src}
          title={title}
          preload="none"
          playsInline
          controls={native}
          onPlay={() => {
            setPlaying(true);
            claim();
          }}
          onPause={() => {
            setPlaying(false);
            setWaiting(false);
          }}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
          onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          onTimeUpdate={(e) => setProgress(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
          onError={() => {
            if (!started) return;
            setFailed(true);
            setWaiting(false);
          }}
          className={`absolute inset-0 size-full ${object}`}
        />
        <button type="button" onClick={toggle} aria-label={`${playing ? "Pause" : "Play"} video: ${title}`} className="group absolute inset-0 size-full focus-visible:-outline-offset-4">
          {!started && poster && <Image src={poster.src} alt="" fill priority={priority} sizes="(min-width: 640px) 32rem, 100vw" unoptimized={!isPublic} className={object} />}
          {!playing && !waiting && (
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-16 place-items-center rounded-full bg-black/45 backdrop-blur-sm transition-transform group-active:scale-95">
                <svg viewBox="0 0 24 24" className="ml-1 size-8 fill-white" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </span>
          )}
          {waiting && (
            <span className="absolute inset-0 grid place-items-center">
              <span className="size-10 animate-spin rounded-full border-[3px] border-white/35 border-t-white" />
            </span>
          )}
        </button>
        {started && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/55 to-transparent pt-10">
            <div className="flex justify-end px-1.5 *:pointer-events-auto">
              <button
                type="button"
                className={round}
                aria-label={muted ? "Turn sound on" : "Mute"}
                onClick={() => {
                  if (ref.current) ref.current.muted = !ref.current.muted;
                }}
              >
                <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                  {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
                </svg>
              </button>
              <button type="button" className={round} aria-label="Full screen" onClick={fullscreen}>
                <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                </svg>
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              aria-label="Position in the video"
              aria-valuetext={`${Math.round(progress * 100)}%`}
              onChange={(e) => {
                const el = ref.current;
                if (el?.duration) el.currentTime = (Number(e.target.value) / 1000) * el.duration;
              }}
              className="video-seek pointer-events-auto block w-full"
              style={{ "--played": `${progress * 100}%` } as React.CSSProperties}
            />
          </div>
        )}
        {failed && (
          <p role="alert" className="absolute inset-x-0 top-0 bg-black/80 px-4 py-3 text-center text-sm font-semibold text-white">
            The video did not load. Check your connection and tap to try again.
          </p>
        )}
      </div>
    </div>
  );
}
