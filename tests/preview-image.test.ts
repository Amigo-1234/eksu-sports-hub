/** Link-preview images for news stories. Run: npm run test:news */
import { test } from "node:test";
import assert from "node:assert/strict";
import { previewImage } from "../src/lib/news/preview-image.ts";

test("a photo stored with the site is previewed at 1,200 px through the image optimizer", () => {
  const p = previewImage({ src: "/news/2026-12-05-galacticos-telu-kick-off/lead.jpg", width: 1600, height: 1200 });
  assert.equal(p.url, "/_next/image?url=%2Fnews%2F2026-12-05-galacticos-telu-kick-off%2Flead.jpg&w=1200&q=75");
  assert.deepEqual([p.width, p.height], [1200, 900]);
});

test("a photo narrower than 1,200 px keeps its own size", () => {
  const p = previewImage({ src: "/news/vc-cup-2026-2027/social-sciences/team-feature.jpg", width: 1125, height: 2000 });
  assert.deepEqual([p.width, p.height], [1125, 2000]);
});

test("remote photos and vector graphics are left as they are", () => {
  const remote = { src: "https://abc.supabase.co/storage/v1/object/public/news-media/posts/x/abcdefgh.jpg", width: 1600, height: 1200 };
  assert.deepEqual(previewImage(remote), { url: remote.src, width: 1600, height: 1200 });
  const svg = { src: "/news/vc-cup-2026-2027/group-draw-social.svg", width: 1080, height: 1350 };
  assert.equal(previewImage(svg).url, svg.src);
  assert.equal(previewImage({ src: "//cdn.example.com/a.jpg", width: 800, height: 600 }).url, "//cdn.example.com/a.jpg");
});

test("photos stored with the site stay under 600 KB (resize to 2,000 px on the long side before adding)", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = new URL("../public/news", import.meta.url).pathname;
  const tooBig: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(jpe?g|png|webp)$/i.test(e.name) && statSync(p).size > 600 * 1024) tooBig.push(p.slice(root.length));
    }
  };
  walk(root);
  assert.deepEqual(tooBig, []);
});
