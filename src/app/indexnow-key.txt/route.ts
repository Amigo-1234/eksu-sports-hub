import { INDEXNOW_KEY } from "@/lib/indexnow";

/** IndexNow key file: proves to search engines that this site sends its own change notices. */
export function GET() {
  return new Response(INDEXNOW_KEY, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
