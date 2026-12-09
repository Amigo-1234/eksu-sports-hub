import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import manifest from "../src/app/manifest.ts";
import { webApplicationLd } from "../src/lib/seo.ts";

const pngSize = (path: string) => {
  const b = readFileSync(path);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

test("manifest meets Chrome's install criteria", () => {
  const m = manifest();
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "/");
  assert.ok(m.name && m.short_name);
  const any = (m.icons ?? []).filter((i) => (i.purpose ?? "any") === "any").map((i) => i.sizes);
  assert.ok(any.includes("192x192"), "needs a 192px icon");
  assert.ok(any.includes("512x512"), "needs a 512px icon");
  assert.ok((m.icons ?? []).some((i) => i.purpose === "maskable" && i.sizes === "512x512"), "needs a maskable icon");
});

test("every manifest icon exists with the declared size", () => {
  for (const icon of manifest().icons ?? []) {
    const file = icon.src === "/apple-icon.png" ? "src/app/apple-icon.png" : `public${icon.src}`;
    assert.ok(existsSync(file), `${file} missing`);
    assert.equal(pngSize(file), icon.sizes, file);
  }
});

test("app structured data is honest and complete", () => {
  const ld = webApplicationLd() as Record<string, unknown>;
  assert.equal(ld["@type"], "WebApplication");
  for (const k of ["name", "url", "applicationCategory", "operatingSystem", "offers", "installUrl", "description"]) assert.ok(ld[k], `missing ${k}`);
  assert.deepEqual(ld.offers, { "@type": "Offer", price: "0", priceCurrency: "NGN" });
  // Never invent ratings, and never point at app stores we are not on.
  assert.equal(ld.aggregateRating, undefined);
  assert.equal(ld.review, undefined);
  const text = JSON.stringify(ld);
  assert.ok(!/play\.google\.com|apps\.apple\.com|itunes\.apple\.com/.test(text));
  assert.ok(!/official (app|website) of ekiti/i.test(text));
});
