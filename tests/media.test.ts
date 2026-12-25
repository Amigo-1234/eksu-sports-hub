import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contributorStatus,
  fitWithin,
  mediaPublicUrl,
  mediaSlug,
  parseVideoUrl,
  publicPathFor,
  publicVideoPathFor,
  reviewActions,
  thumbOf,
  uploadPath,
  videoUploadPath,
  VIDEO_PROVIDERS,
} from "../src/lib/media/core.ts";
import { formatDuration, mp4Problem, readMp4 } from "../src/lib/media/mp4.ts";
import { PLATFORM_PUBLISHER } from "../src/lib/media/publisher.ts";
import { brandFor, VC_CUP_2026_2027_ID } from "../src/lib/competition-brands.ts";

const TEAM = "ad5919a6-4531-49cd-8513-ab4a75826a54";
const USER = "11111111-2222-4333-8444-555555555555";
const ITEM = "3529eb77-01dc-437a-a116-897955665cfd";
const HASH = "0123456789abcdef0123456789abcdef";

test("parses every common YouTube link form", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ?feature=share",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ]) {
    assert.deepEqual(parseVideoUrl(url), { provider: "youtube", id: "dQw4w9WgXcQ" }, url);
  }
});

test("rejects non-video and malicious links", () => {
  for (const url of [
    "",
    "not a url",
    "https://evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ<script>",
    "javascript:alert(1)//youtu.be/dQw4w9WgXcQ",
    "https://user:pass@youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/@channel",
    "https://www.youtube.com/playlist?list=PL123",
    `https://youtu.be/${"a".repeat(600)}`,
  ]) {
    assert.equal(parseVideoUrl(url), null, url);
  }
});

test("video embeds use the privacy-enhanced player", () => {
  const yt = VIDEO_PROVIDERS.youtube;
  assert.match(yt.embedUrl("dQw4w9WgXcQ"), /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
  assert.equal(yt.thumbnail("dQw4w9WgXcQ"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
});

test("upload paths are team- and uploader-scoped with content-hash names", () => {
  assert.equal(uploadPath(TEAM, USER, HASH), `${TEAM}/${USER}/${HASH}.jpg`);
  assert.equal(uploadPath(TEAM, USER, HASH, true), `${TEAM}/${USER}/${HASH}-t.jpg`);
  assert.equal(uploadPath("admin", USER, HASH), `admin/${USER}/${HASH}.jpg`);
  assert.throws(() => uploadPath("../etc", USER, HASH));
  assert.throws(() => uploadPath(TEAM, "x", HASH));
  assert.throws(() => uploadPath(TEAM, USER, "../../passwd"));
  assert.throws(() => uploadPath(TEAM, USER, "ABCDEF0123456789"));
  assert.equal(thumbOf(`${TEAM}/${USER}/${HASH}.jpg`), `${TEAM}/${USER}/${HASH}-t.jpg`);
});

test("public copies live under items/<id>/ and keep only the file name", () => {
  assert.equal(publicPathFor(ITEM, `${TEAM}/${USER}/${HASH}.jpg`), `items/${ITEM}/${HASH}.jpg`);
  assert.equal(publicPathFor(ITEM, `${TEAM}/${USER}/${HASH}-t.jpg`), `items/${ITEM}/${HASH}-t.jpg`);
  assert.throws(() => publicPathFor(ITEM, `${TEAM}/${USER}/evil.png`));
  assert.throws(() => publicPathFor("x", `${TEAM}/${USER}/${HASH}.jpg`));
  assert.equal(mediaPublicUrl(`items/${ITEM}/${HASH}.jpg`, "https://x.supabase.co/"), `https://x.supabase.co/storage/v1/object/public/media-public/items/${ITEM}/${HASH}.jpg`);
});

test("photos are scaled down to fit, never enlarged", () => {
  assert.deepEqual(fitWithin(4032, 3024, 2048), { width: 2048, height: 1536 });
  assert.deepEqual(fitWithin(3024, 4032, 640), { width: 480, height: 640 });
  assert.deepEqual(fitWithin(800, 600, 2048), { width: 800, height: 600 });
});

test("slugs are readable, URL-safe and unique per item", () => {
  assert.equal(mediaSlug("Galácticos v Agbana — Semi-final Highlights!", ITEM), "galacticos-v-agbana-semi-final-highlights-3529eb77");
  assert.equal(mediaSlug("", ITEM), "media-3529eb77");
  assert.match(mediaSlug("x".repeat(300), ITEM), /^[a-z0-9-]{3,120}$/);
});

test("editorial actions follow the status machine", () => {
  assert.deepEqual(reviewActions("SUBMITTED", "VIDEO"), ["START_REVIEW", "APPROVE", "REQUEST_CHANGES", "REJECT", "PUBLISH"]);
  assert.deepEqual(reviewActions("PUBLISHED", "PHOTOS"), ["UNPUBLISH", "REMOVE"]);
  assert.ok(!reviewActions("APPROVED", "STORY").includes("PUBLISH"), "stories publish through the newsroom");
  assert.deepEqual(reviewActions("REJECTED", "PHOTOS"), []);
  assert.deepEqual(reviewActions("REMOVED", "VIDEO"), []);
  assert.ok(!reviewActions("PUBLISHED", "VIDEO").includes("PUBLISH"), "no duplicate publishing");
});

test("contributors see simple statuses", () => {
  assert.equal(contributorStatus("UNDER_REVIEW").label, "Under review");
  assert.equal(contributorStatus("REJECTED").label, "Not accepted");
  assert.equal(contributorStatus("CHANGES_REQUESTED").tone, "warn");
});

/* ---- Official publisher and video uploads (Phase 6) ---- */

test("video paths are fixed by the uploader and the content hash", () => {
  assert.equal(videoUploadPath(USER, HASH), `admin/${USER}/${HASH}.mp4`);
  assert.throws(() => videoUploadPath("../x", HASH));
  assert.throws(() => videoUploadPath(USER, "nope"));
  assert.equal(publicVideoPathFor(ITEM, `admin/${USER}/${HASH}.mp4`), `items/${ITEM}/${HASH}.mp4`);
  assert.throws(() => publicVideoPathFor(ITEM, `admin/${USER}/${HASH}.jpg`));
});

const box = (type: string, ...parts: Uint8Array[]) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const u32 = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 4);
  n.forEach((v, i) => b.writeUInt32BE(v, i * 4));
  return b;
};
const track = (kind: string, codec: string) =>
  box("trak", box("mdia", box("hdlr", u32(0, 0), Buffer.from(kind), Buffer.alloc(13)), box("minf", box("stbl", box("stsd", u32(0, 1), box(codec, Buffer.alloc(16)))))));
const movie = (seconds: number, ...tracks: Buffer[]) => box("moov", box("mvhd", u32(0, 0, 0, 1000, seconds * 1000), Buffer.alloc(80)), ...tracks);
const ftyp = box("ftyp", Buffer.from("isom0000"));

test("the MP4 header is read wherever it sits in the file", async () => {
  const moov = movie(42, track("vide", "avc1"), track("soun", "mp4a"));
  const expected = { video: "avc1", audio: "mp4a", duration: 42 };
  assert.deepEqual(await readMp4(new Blob([ftyp, moov, box("mdat", Buffer.alloc(5000))])), expected);
  assert.deepEqual(await readMp4(new Blob([ftyp, box("mdat", Buffer.alloc(5000)), moov])), expected, "iPhone files keep it at the end");
  assert.equal(mp4Problem(expected, 180), null);
});

test("videos that would not play everywhere are refused with a reason", async () => {
  const check = async (...parts: Buffer[]) => mp4Problem(await readMp4(new Blob(parts as BlobPart[])), 180) ?? "";
  assert.match(await check(ftyp, movie(10, track("vide", "hvc1"))), /Most Compatible/);
  assert.match(await check(ftyp, movie(10, track("vide", "av01"))), /H\.264/);
  assert.match(await check(ftyp, movie(10, track("vide", "avc1"), track("soun", "ac-3"))), /AAC/);
  assert.match(await check(ftyp, movie(181, track("vide", "avc1"))), /3:01 long.*YouTube/);
  assert.match(await check(Buffer.from("not a video, whatever its name says")), /not a readable MP4/);
  assert.match(await check(Buffer.alloc(0)), /not a readable MP4/);
  assert.match(await check(ftyp, movie(10, track("vide", "avc1")).subarray(0, 60)), /not a readable MP4/, "cut-off file");
});

test("durations and the official identity read as written", () => {
  assert.equal(formatDuration(95), "1:35");
  assert.equal(formatDuration(179.6), "3:00");
  assert.equal(PLATFORM_PUBLISHER.name, "EKSU Sports Hub");
  assert.equal(brandFor(VC_CUP_2026_2027_ID)?.media?.label, "VC Cup 2026/2027");
});
