/**
 * Reads the header of an MP4 / MOV file in the browser, before anything is
 * uploaded: which codecs it uses, how long it is and its size on screen.
 *
 * Why: a file can end in .mp4 and still play on few phones. iPhones record in
 * HEVC by default, which most Android phones and many computers cannot play.
 * We never transcode, so only H.264 video with AAC sound (plays everywhere) is
 * accepted. Only the header is read, never the whole file.
 */
export interface Mp4Info {
  /** Four-letter codec names, e.g. "avc1", "hvc1", "mp4a". */
  video: string | null;
  audio: string | null;
  duration: number;
}

interface Source {
  size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

const MAX_HEADER = 16 * 1024 * 1024;
const fourcc = (d: DataView, o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));

/** Boxes between two offsets: [type, content start, end]. Stops at the first malformed one. */
function boxes(d: DataView, from: number, to: number): [string, number, number][] {
  const out: [string, number, number][] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = d.getUint32(o);
    let head = 8;
    if (size === 1 && o + 16 <= to) {
      size = d.getUint32(o + 8) * 2 ** 32 + d.getUint32(o + 12);
      head = 16;
    } else if (size === 0) size = to - o;
    if (size < head || o + size > to) break;
    out.push([fourcc(d, o + 4), o + head, o + size]);
    o += size;
  }
  return out;
}

function find(d: DataView, from: number, to: number, path: string[]): [number, number] | null {
  let range: [number, number] = [from, to];
  for (const name of path) {
    const b = boxes(d, range[0], range[1]).find(([t]) => t === name);
    if (!b) return null;
    range = [b[1], b[2]];
  }
  return range;
}

/** Null when the file is not an MP4 / MOV with a readable header. */
export async function readMp4(file: Source): Promise<Mp4Info | null> {
  let o = 0;
  let first = true;
  for (let i = 0; i < 200 && o + 8 <= file.size; i++) {
    const h = new DataView(await file.slice(o, Math.min(o + 16, file.size)).arrayBuffer());
    if (h.byteLength < 8) return null;
    const type = fourcc(h, 4);
    if (first && !["ftyp", "wide", "mdat", "moov", "free", "skip"].includes(type)) return null;
    first = false;
    let size = h.getUint32(0);
    if (size === 1 && h.byteLength >= 16) size = h.getUint32(8) * 2 ** 32 + h.getUint32(12);
    else if (size === 0) size = file.size - o;
    if (size < 8) return null;
    if (type === "moov") {
      if (size > MAX_HEADER) return null;
      return readMoov(new DataView(await file.slice(o, o + size).arrayBuffer()));
    }
    o += size;
  }
  return null;
}

function readMoov(d: DataView): Mp4Info | null {
  const all = boxes(d, 0, d.byteLength);
  const [, start, end] = all[0] ?? [];
  if (start === undefined || end === undefined) return null;
  const info: Mp4Info = { video: null, audio: null, duration: 0 };
  const mvhd = find(d, start, end, ["mvhd"]);
  if (mvhd) {
    const v1 = d.getUint8(mvhd[0]) === 1;
    const scale = d.getUint32(mvhd[0] + (v1 ? 20 : 12));
    const length = v1 ? d.getUint32(mvhd[0] + 24) * 2 ** 32 + d.getUint32(mvhd[0] + 28) : d.getUint32(mvhd[0] + 16);
    if (scale > 0) info.duration = length / scale;
  }
  for (const [type, from, to] of boxes(d, start, end)) {
    if (type !== "trak") continue;
    const hdlr = find(d, from, to, ["mdia", "hdlr"]);
    const stsd = find(d, from, to, ["mdia", "minf", "stbl", "stsd"]);
    if (!hdlr || !stsd || stsd[0] + 16 > stsd[1]) continue;
    const kind = fourcc(d, hdlr[0] + 8);
    const codec = fourcc(d, stsd[0] + 12);
    if (kind === "vide") info.video ??= codec;
    if (kind === "soun") info.audio ??= codec;
  }
  return info;
}

/** Why this file cannot be published, in words an administrator can act on; null when it is fine. */
export function mp4Problem(info: Mp4Info | null, maxSeconds: number): string | null {
  if (!info || !info.video) return "This file is not a readable MP4 video. Export it as MP4 (H.264), or use a YouTube link.";
  if (/^(hvc1|hev1|dvh1|dvhe)$/.test(info.video)) {
    return "This video is in the iPhone “High Efficiency” format (HEVC), which many Android phones and computers cannot play. Export it as H.264, or upload it to YouTube and use the link. For new recordings: iPhone Settings → Camera → Formats → Most Compatible.";
  }
  if (!/^avc[13]$/.test(info.video)) return "This video format does not play on every phone. Export it as MP4 (H.264), or use a YouTube link.";
  if (info.audio && info.audio !== "mp4a") return "The sound in this video does not play on every phone. Export it with AAC sound, or use a YouTube link.";
  if (info.duration > maxSeconds) return `This video is ${formatDuration(info.duration)} long. Uploads can be up to ${formatDuration(maxSeconds)}: use YouTube for longer videos.`;
  return null;
}

/** 95 → "1:35" */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
