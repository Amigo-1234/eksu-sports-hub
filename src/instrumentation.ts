/**
 * Server start-up hook. Logs the memory budget once and then every 10 minutes
 * (one short line each), so Render's logs show how close the 512 MB instance
 * is to its limit before any crash.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { memorySnapshot } = await import("./lib/server-memory");
  console.log(`[memory] start ${JSON.stringify(memorySnapshot())}`);
  const timer = setInterval(() => console.log(`[memory] ${JSON.stringify(memorySnapshot())}`), 10 * 60_000);
  timer.unref();
}
