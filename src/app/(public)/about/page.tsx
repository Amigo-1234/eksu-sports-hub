import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl, breadcrumbLd, organizationLd, SITE_NAME, SITE_URL, webApplicationLd, websiteLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: `About EKSU Sports Hub — EKSU Football Live Scores App | ${SITE_NAME}` },
  description:
    "EKSU Sports Hub is a live-score web app for Ekiti State University (EKSU) football: live scores, fixtures, results, tables, team and player profiles and news. Install it from your browser — no app store needed.",
  alternates: { canonical: "/about" },
};

/** What the site is, in plain words, for people and search engines. */
export default function AboutPage() {
  return (
    <article className="max-w-3xl pt-2 sm:pt-4">
      <JsonLd
        data={[
          organizationLd(),
          websiteLd(),
          webApplicationLd(),
          {
            "@type": "AboutPage",
            "@id": `${absoluteUrl("/about")}#page`,
            url: absoluteUrl("/about"),
            name: "About EKSU Sports Hub",
            isPartOf: { "@id": `${SITE_URL}/#website` },
            about: { "@id": `${SITE_URL}/#app` },
          },
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "About", path: "/about" },
          ]),
        ]}
      />
      <h1 className="font-display text-[26px] leading-tight font-extrabold uppercase sm:text-[32px]">
        EKSU Sports Hub — EKSU football live scores, fixtures, results, teams and players
      </h1>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed">
        <p>
          <strong>EKSU Sports Hub</strong> is the live-score website and app for football at Ekiti State University (EKSU), Ado-Ekiti. Matches
          are recorded minute by minute by match operators, so goals, cards and substitutions appear on the site as they happen.
        </p>
        <h2 className="pt-2 font-display text-xl font-extrabold uppercase">What you can find</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><Link href="/live" className="text-brand-fg hover:underline">Live scores</Link> and match timelines for EKSU football matches.</li>
          <li><Link href="/fixtures" className="text-brand-fg hover:underline">Fixtures</Link> and <Link href="/results" className="text-brand-fg hover:underline">results</Link> for faculty, departmental and campus competitions.</li>
          <li><Link href="/table" className="text-brand-fg hover:underline">League tables</Link>, top scorers and <Link href="/competitions" className="text-brand-fg hover:underline">competitions</Link>.</li>
          <li>Team pages with squads, form and records, and <Link href="/players" className="text-brand-fg hover:underline">player profiles</Link> with appearances, goals, assists and cards.</li>
          <li><Link href="/news" className="text-brand-fg hover:underline">EKSU sports news</Link>, match reports and photos.</li>
        </ul>
        <h2 className="pt-2 font-display text-xl font-extrabold uppercase">Is there an EKSU live-score app?</h2>
        <p>
          Yes — EKSU Sports Hub is an installable web app (a PWA). See <Link href="/install" className="text-brand-fg hover:underline">how to install it</Link>. Open <a href={SITE_URL} className="text-brand-fg hover:underline">eksusportshub.com.ng</a> in
          your phone&apos;s browser and choose <em>Add to Home Screen</em> (iPhone) or <em>Install app</em> (Android/Chrome). It then opens like an app and
          can send match alerts. It is not listed on the Google Play Store or Apple App Store, and it is free to use.
        </p>
        <h2 className="pt-2 font-display text-xl font-extrabold uppercase">Where the information comes from</h2>
        <p>
          Fixtures, squads and results are entered by the site&apos;s administrators and match operators from team registrations and the matches
          themselves. Player statistics count only matches recorded on the site. Private details such as matriculation or phone numbers are never
          published.
        </p>
        <p className="text-sm text-ink-muted">
          EKSU Sports Hub is an independent sports website and is not an official website of Ekiti State University.
        </p>
      </div>
    </article>
  );
}
