import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/*
 * Rendered share cards on local disk (not memory). Satori + PNG encoding is the
 * heaviest thing the server does; link-preview bots and shares fetch the same
 * card again and again. The key includes a hash of everything the card shows,
 * so any change to the match draws a fresh card. Disk on the host is
 * temporary: a restart simply starts with an empty cache.
 */

const DIR = join(tmpdir(), "eksu-share-cards");
const MAX_FILES = 300;

export const cardKey = (id: string, format: string, content: unknown) =>
  `${id.replace(/[^a-z0-9-]/gi, "")}-${format}-${createHash("sha1").update(JSON.stringify(content)).digest("hex").slice(0, 16)}.png`;

export async function readCard(key: string): Promise<Buffer | null> {
  try {
    return await readFile(join(DIR, key));
  } catch {
    return null;
  }
}

export async function writeCard(key: string, png: ArrayBuffer): Promise<void> {
  try {
    await mkdir(DIR, { recursive: true });
    const prefix = key.slice(0, key.lastIndexOf("-") + 1);
    const files = await readdir(DIR);
    // Older versions of this card are removed; past the cap, a batch of others too.
    const stale = files.filter((f) => f.startsWith(prefix) && f !== key);
    const overflow = files.length - stale.length >= MAX_FILES ? files.filter((f) => !stale.includes(f)).slice(0, 50) : [];
    await Promise.all([...stale, ...overflow].map((f) => unlink(join(DIR, f)).catch(() => {})));
    await writeFile(join(DIR, key), Buffer.from(png));
  } catch {
    // A cache that cannot write is not an error: the card was still served.
  }
}
