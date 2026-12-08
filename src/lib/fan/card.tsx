import "server-only";
import { BRAND, fileDataUri } from "@/lib/match-card";
import type { Badge, BoardStats } from "./league";
import { accuracy } from "./league";

/** 1080×1920 "my prediction league" card for WhatsApp Status. Real stats only. */
export async function LeagueCard({
  name,
  stats,
  badges,
  vc,
}: {
  name: string;
  stats: BoardStats;
  badges: Badge[];
  vc: boolean;
}) {
  const logo = await fileDataUri("brand/eksu-crest-192.png", "image/png");
  const acc = accuracy(stats.correct, stats.settled);
  const earned = badges.filter((b) => b.earned).slice(0, 6);
  const tile = (label: string, value: string) => (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: 220,
        padding: "26px 0",
        borderRadius: 28,
        background: "rgba(255,255,255,0.08)",
      }}
    >
      <div
        style={{
          display: "flex",
          fontFamily: "Barlow",
          fontSize: 92,
          lineHeight: 1,
        }}
      >
        {value}
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: "Inter",
          fontSize: 26,
          marginTop: 10,
          color: "rgba(255,255,255,0.7)",
          letterSpacing: 2,
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
    </div>
  );
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "100px 60px 90px",
        color: "#fff",
        background: `linear-gradient(160deg, ${BRAND.mid} 0%, ${BRAND.deep} 60%, #1a0710 100%)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element -- Satori renders plain img
          <img src={logo} width={96} height={96} alt="" />
        )}
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow",
            fontSize: 64,
            letterSpacing: 2,
          }}
        >
          EKSU <span style={{ color: BRAND.gold, marginLeft: 12 }}>SPORTS</span>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Inter",
            fontSize: 34,
            color: BRAND.gold,
            letterSpacing: 5,
            textTransform: "uppercase",
          }}
        >
          {vc ? "VC Cup Prediction Challenge" : "Prediction League"}
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow",
            fontSize: 96,
            marginTop: 30,
            textAlign: "center",
            textTransform: "uppercase",
            lineHeight: 1,
          }}
        >
          {name}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", marginTop: 50 }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Barlow",
              fontSize: 300,
              lineHeight: 0.9,
              color: BRAND.gold,
            }}
          >
            {stats.rank ? `#${stats.rank}` : "—"}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Inter",
            fontSize: 36,
            marginTop: 16,
            color: "rgba(255,255,255,0.8)",
          }}
        >
          {stats.rank ? `of ${stats.participants} players` : "Not ranked yet"}
        </div>
        <div style={{ display: "flex", gap: 24, marginTop: 70 }}>
          {tile("Points", String(stats.points))}
          {tile("Accuracy", acc != null ? `${acc}%` : "—")}
          {tile("Streak", String(stats.streak))}
          {tile("Exact", String(stats.exact))}
        </div>
        {earned.length > 0 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 14,
              marginTop: 60,
              maxWidth: 960,
            }}
          >
            {earned.map((b) => (
              <div
                key={b.id}
                style={{
                  display: "flex",
                  padding: "12px 26px",
                  borderRadius: 999,
                  border: `3px solid ${BRAND.gold}`,
                  fontFamily: "Inter",
                  fontSize: 28,
                  color: BRAND.gold,
                }}
              >
                {b.name}
              </div>
            ))}
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", fontFamily: "Barlow", fontSize: 54 }}>
          Think you can beat me?
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Inter",
            fontSize: 32,
            marginTop: 12,
            color: "rgba(255,255,255,0.75)",
          }}
        >
          eksusportshub.com.ng/predictions
        </div>
      </div>
    </div>
  );
}
