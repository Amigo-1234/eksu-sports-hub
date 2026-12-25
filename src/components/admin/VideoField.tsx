"use client";

import { useEffect, useRef, useState } from "react";
import { preparePhoto, uploadPrepared } from "@/components/media/upload";
import { checkVideo, uploadVideo, type CheckedVideo } from "@/components/media/video-upload";
import { MEDIA_MAX_VIDEO_BYTES, MEDIA_MAX_VIDEO_SECONDS, type UploadedPhoto, type UploadedVideo } from "@/lib/media/core";
import { formatDuration } from "@/lib/media/mp4";
import { btn } from "./ui";

const MB = 1024 * 1024;

/**
 * A video file and its cover image: picked, checked on the device, then sent
 * straight to storage with progress. The cover is a frame of the video or an
 * image of the editor's choice.
 */
export function useVideoUpload({ initial, initialUrl, initialCover, initialCoverUrl, userId }: { initial: UploadedVideo | null; initialUrl?: string; initialCover: UploadedPhoto | null; initialCoverUrl?: string; userId: string }) {
  const [file, setFile] = useState<UploadedVideo | null>(initial);
  const [url, setUrl] = useState(initialUrl ?? "");
  const [checked, setChecked] = useState<CheckedVideo | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [cover, setCover] = useState<UploadedPhoto | null>(initialCover);
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl ?? "");
  const [coverBusy, setCoverBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function chooseCover(image: Blob, name = "cover.jpg") {
    setCoverBusy(true);
    try {
      const prepared = await preparePhoto(new File([image], name, { type: image.type || "image/jpeg" }));
      const { path, thumb } = await uploadPrepared(prepared, "admin", userId, () => {});
      setCover({ path, thumb, width: prepared.width, height: prepared.height });
      setCoverUrl(URL.createObjectURL(prepared.full));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The cover image could not be uploaded.");
    } finally {
      setCoverBusy(false);
    }
  }

  async function send(v: CheckedVideo) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setError("");
    setProgress(0);
    try {
      const uploaded = await uploadVideo(v, userId, setProgress, controller.signal);
      if (!controller.signal.aborted) setFile(uploaded);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "The upload failed.");
    } finally {
      if (abort.current === controller) setProgress(null);
    }
  }

  async function pick(picked: File) {
    abort.current?.abort();
    setError("");
    setChecking(true);
    try {
      const v = await checkVideo(picked);
      setChecked(v);
      setFile(null);
      setCover(null);
      setCoverUrl("");
      setUrl(v.url);
      const frame = v.frames[1] ?? v.frames[0];
      void send(v);
      if (frame) await chooseCover(frame);
    } catch (e) {
      setError(e instanceof Error ? e.message : "This video could not be read.");
    } finally {
      setChecking(false);
    }
  }

  return {
    file, url, checked, progress, checking, error, cover, coverUrl, coverBusy, pick, chooseCover,
    retry: checked && !file && progress === null ? () => send(checked) : null,
    cancel: () => {
      abort.current?.abort();
      setProgress(null);
      setChecked(null);
      setFile(initial);
      setUrl(initialUrl ?? "");
      setCover(initialCover);
      setCoverUrl(initialCoverUrl ?? "");
    },
    busy: checking || progress !== null || coverBusy,
  };
}

export function VideoField({ state }: { state: ReturnType<typeof useVideoUpload> }) {
  const input = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const { file, checked, progress, checking, error, cover, coverUrl, coverBusy } = state;
  const [frames, setFrames] = useState<string[]>([]);
  const list = checked?.frames;
  useEffect(() => {
    const urls = (list ?? []).map((b) => URL.createObjectURL(b));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URLs must be created and released together
    setFrames(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [list]);
  const percent = Math.round((progress ?? 0) * 100);
  const info = checked ? { duration: checked.duration, size: checked.file.size, name: checked.file.name } : file ? { duration: file.duration, size: file.size ?? 0, name: "Uploaded video" } : null;

  return (
    <div className="space-y-4">
      <div>
        <button type="button" className={`${info ? btn.secondary : btn.primary} w-full sm:w-auto`} disabled={checking || progress !== null} onClick={() => input.current?.click()}>
          {checking ? "Checking the video…" : info ? "Replace video" : "Choose video"}
        </button>
        <input
          ref={input}
          type="file"
          accept="video/mp4,video/quicktime,.mp4,.m4v,.mov"
          hidden
          data-testid="video-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void state.pick(f);
          }}
        />
        <p className="mt-1.5 text-xs text-ink-muted">
          MP4 or iPhone video, up to {MEDIA_MAX_VIDEO_BYTES / MB} MB and {MEDIA_MAX_VIDEO_SECONDS / 60} minutes. For anything longer or larger, use a YouTube link.
        </p>
      </div>

      {info && (
        <div className="rounded-lg border border-line p-3 text-sm">
          <p className="truncate font-semibold">{info.name}</p>
          <p className="text-xs text-ink-muted">
            {formatDuration(info.duration)}
            {info.size > 0 && ` · ${(info.size / MB).toFixed(1)} MB`}
            {file && " · Uploaded"}
          </p>
          {progress !== null && (
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-label="Video upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <div className="h-full bg-brand-700 transition-[width]" style={{ width: `${percent}%` }} />
              </div>
              <span className="w-10 text-right text-xs font-semibold tabular-nums">{percent}%</span>
              <button type="button" className="h-9 text-xs font-semibold underline" onClick={state.cancel}>
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-loss/40 bg-live-soft p-3 text-sm font-semibold text-loss">
          <p>{error}</p>
          {state.retry && (
            <button type="button" className={`${btn.small} mt-2`} onClick={state.retry}>
              Try again
            </button>
          )}
        </div>
      )}

      {info && (
        <div>
          <p className="mb-1 text-sm font-bold">Cover image</p>
          <div className="flex flex-wrap items-center gap-2">
            {frames.map((src, i) => (
              <button key={src} type="button" disabled={coverBusy} onClick={() => checked && state.chooseCover(checked.frames[i])} className="overflow-hidden rounded-lg border-2 border-line hover:border-brand-700 disabled:opacity-60" aria-label={`Use frame ${i + 1} as the cover`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local frame */}
                <img src={src} alt="" className="h-14 w-24 object-cover" />
              </button>
            ))}
            {frames.length === 0 && coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- local or signed preview
              <img src={coverUrl} alt="Current cover" className="h-14 w-24 rounded-lg object-cover" />
            )}
            <button type="button" className={btn.small} disabled={coverBusy} onClick={() => coverInput.current?.click()}>
              {coverBusy ? "Saving cover…" : "Use my own image"}
            </button>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void state.chooseCover(f, f.name);
              }}
            />
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">{cover ? "Shown before the video plays. See it in the preview." : coverBusy ? "" : "Choose the image people see before the video plays."}</p>
        </div>
      )}
    </div>
  );
}
