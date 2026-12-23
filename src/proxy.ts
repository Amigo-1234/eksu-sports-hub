import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decide, lookupPlayer, profileSlug } from "@/lib/player-gate";
import { idKeyFromSlug } from "@/lib/players";

/**
 * Refreshes the Supabase session cookie for staff routes (/op, /admin, /auth, /media-desk)
 * and sends signed-out visitors to the right login page. Authorization itself
 * happens on the server (requireAdmin) and in Postgres (RLS + RPC checks on
 * auth.uid()); this is only session plumbing.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const path = request.nextUrl.pathname;
  if (path.startsWith("/players/")) return playerGate(request, { url, key });
  const area = path.startsWith("/admin") ? "admin" : path.startsWith("/auth") ? "auth" : path.startsWith("/media-desk") ? "media" : "op";

  // The operator console may run on the in-browser demo backend (no session).
  if (area === "op" && process.env.NEXT_PUBLIC_OPERATOR_BACKEND !== "supabase") {
    return NextResponse.next({ request });
  }
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  if (data.user || area === "auth") return response;

  const loginPath = area === "admin" ? "/admin/login" : area === "media" ? "/media-desk/login" : "/op/login";
  if (path.startsWith(loginPath)) return response;
  const login = request.nextUrl.clone();
  login.pathname = loginPath;
  login.search = "";
  login.searchParams.set("next", path);
  return NextResponse.redirect(login);
}

/**
 * Public player profiles: answer with the real HTTP status before the page
 * streams (see src/lib/player-gate.ts). 404 for unknown/hidden players, 308 to
 * the current address, 503 + Retry-After when the database is unreachable.
 */
async function playerGate(request: NextRequest, env: { url?: string; key?: string }) {
  const path = request.nextUrl.pathname;
  const slug = profileSlug(path);
  const idKey = slug ? idKeyFromSlug(slug) : null;
  const lookup = idKey ? await lookupPlayer(idKey, env) : null;
  const decision = decide(path, lookup);
  switch (decision.kind) {
    case "pass":
      return NextResponse.next({ request });
    case "redirect": {
      const to = request.nextUrl.clone();
      to.pathname = decision.to;
      return NextResponse.redirect(to, 308);
    }
    case "not-found":
      // An address no page matches renders the site's not-found page with a real 404.
      return NextResponse.rewrite(new URL("/players/_/not-a-player", request.url), { status: 404 });
    case "unavailable":
      return new NextResponse(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Temporarily unavailable · EKSU Sports Hub</title></head><body style="font-family:system-ui,sans-serif;padding:2rem"><h1>Player profile temporarily unavailable</h1><p>Please try again in a minute.</p><p><a href="/players">All players</a></p></body></html>',
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "120", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
      );
  }
}

export const config = {
  matcher: ["/op/:path*", "/admin/:path*", "/auth/:path*", "/media-desk/:path*", "/players/:slug"],
};
