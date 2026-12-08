import { ImageResponse } from "next/og";
import { getCompetitions } from "@/lib/data";
import { LeagueCard } from "@/lib/fan/card";
import {
  badgesFrom,
  isVcCup,
  type FanExtras,
  type PredictBoard,
} from "@/lib/fan/league";
import { fanRpc } from "@/lib/fan/server";
import { cardFonts } from "@/lib/match-card";
import { deviceToken } from "@/lib/notifications/server";

/** GET /predictions/card?vc=1 → this device's own league card (PNG). Never cached: it is personal. */
export async function GET(request: Request) {
  const token = await deviceToken();
  if (!token) return new Response("Join the league first", { status: 401 });
  const wantVc = new URL(request.url).searchParams.get("vc") === "1";
  const vc = wantVc ? ((await getCompetitions()).find(isVcCup) ?? null) : null;
  const [board, extras] = await Promise.all([
    fanRpc<PredictBoard>("service_fan_predict_board", {
      p_token: token,
      p_competition_id: vc?.id ?? null,
    }),
    fanRpc<FanExtras>("service_fan_extras", { p_token: token }),
  ]);
  if (!board?.name || !board.stats)
    return new Response("Join the league first", { status: 401 });
  try {
    return new ImageResponse(
      await LeagueCard({
        name: board.name,
        stats: board.stats,
        badges: extras?.badges ? badgesFrom(extras.badges) : [],
        vc: Boolean(vc),
      }),
      {
        width: 1080,
        height: 1920,
        fonts: await cardFonts(),
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch {
    return new Response("Could not draw the card", { status: 500 });
  }
}
