/**
 * Server start-up hook. Logs the memory budget once and then every 10 minutes
 * (one short line each), so Render's logs show how close the 512 MB instance
 * is to its limit before any crash.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  await limitImageMemory();
  const { memorySnapshot } = await import("./lib/server-memory");
  console.log(`[memory] start ${JSON.stringify(memorySnapshot())}`);
  const timer = setInterval(() => console.log(`[memory] ${JSON.stringify(memorySnapshot())}`), 10 * 60_000);
  timer.unref();
}

/**
 * Keep photo resizing inside the 512 MB instance.
 *
 * Next resizes photos for <Image> with sharp (libvips), whose memory lives
 * outside the JavaScript heap, so --max-old-space-size does not cap it. The
 * memory log shows the heap steady near 120 MB while the process grows to
 * 380 MB over a day and jumped by 190 MB in one burst before the Dec 29 kill.
 * libvips keeps a cache of recent operations (up to 50 MB and 100 items) and
 * can run several threads per photo, sized from the CPUs the machine reports,
 * which can be more than this instance's half CPU. One thread and no cache make each resize a little
 * slower but keep its memory small. Resized photos are still cached on disk.
 * libvips settings are process-wide, so this also covers Next's own copy.
 */
async function limitImageMemory() {
  try {
    const sharp = (await import("sharp")).default;
    sharp.cache(false);
    sharp.concurrency(1);
    console.log("[memory] photo resizing: 1 thread, no libvips cache");
  } catch {
    // sharp is optional: without it Next serves photos unresized.
  }
}
