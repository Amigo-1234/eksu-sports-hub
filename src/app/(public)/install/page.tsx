import type { Metadata } from "next";
import Link from "next/link";
import { InstallAppButton } from "@/components/onboarding/InstallAppButton";
import { JsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl, breadcrumbLd, SITE_NAME, SITE_URL, webApplicationLd } from "@/lib/seo";

const TITLE = "Install the EKSU Sports Hub App — EKSU Live Score App for iPhone & Android";
const DESCRIPTION =
  "Get the free EKSU Sports Hub app for EKSU football live scores, fixtures, results, teams, player stats and news. Install it from your browser on iPhone or Android in a few taps — no app store needed.";

export const metadata: Metadata = {
  title: { absolute: `${TITLE} | ${SITE_NAME}` },
  description: DESCRIPTION,
  alternates: { canonical: "/install" },
  openGraph: { type: "website", url: "/install", title: TITLE, description: DESCRIPTION, siteName: SITE_NAME, images: [{ url: "/brand/app-icon-512.png", width: 512, height: 512, alt: "EKSU Sports Hub app icon" }] },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <li className="flex gap-3">
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white">{n}</span>
    <span className="pt-0.5">{children}</span>
  </li>
);

/** How to install the EKSU Sports Hub web app (works without JavaScript; the button is a shortcut). */
export default function InstallPage() {
  return (
    <article className="max-w-3xl pt-2 sm:pt-4">
      <JsonLd
        data={[
          webApplicationLd(),
          {
            "@type": "WebPage",
            "@id": `${absoluteUrl("/install")}#page`,
            url: absoluteUrl("/install"),
            name: TITLE,
            description: DESCRIPTION,
            isPartOf: { "@id": `${SITE_URL}/#website` },
            about: { "@id": `${SITE_URL}/#app` },
          },
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Install the app", path: "/install" },
          ]),
        ]}
      />
      <h1 className="font-display text-[26px] leading-tight font-extrabold uppercase sm:text-[32px]">Install the EKSU Sports Hub app</h1>
      <p className="mt-2 text-[15px] leading-relaxed">
        <strong>EKSU Sports Hub</strong> is the free live-score app for Ekiti State University football: live scores, fixtures, results, league
        tables, team profiles, player statistics and sports news. It is a web app — you install it straight from this website, and it then opens from
        your Home Screen like any other app. It is not listed on the Google Play Store or Apple App Store, and you don&apos;t need them.
      </p>
      <div className="mt-4">
        <InstallAppButton />
      </div>

      <section aria-labelledby="iphone-h" className="mt-6 rounded-card border border-line bg-surface p-4">
        <h2 id="iphone-h" className="font-display text-xl font-extrabold uppercase">On iPhone or iPad</h2>
        <ol className="mt-3 space-y-2.5 text-[15px]">
          <Step n={1}>Open <strong>eksusportshub.com.ng</strong> in <strong>Safari</strong>.</Step>
          <Step n={2}>Tap the <strong>Share</strong> button (the square with an arrow pointing up).</Step>
          <Step n={3}>Scroll down and tap <strong>Add to Home Screen</strong>.</Step>
          <Step n={4}>Tap <strong>Add</strong>. The EKSU Sports icon appears on your Home Screen.</Step>
        </ol>
        <p className="mt-3 text-sm text-ink-muted">
          Using Chrome on iPhone? Recent versions also show <em>Add to Home Screen</em> in the Share menu; otherwise open the site in Safari. To get match
          notifications on iPhone, open the app from the Home Screen icon first (iOS 16.4 or later).
        </p>
      </section>

      <section aria-labelledby="android-h" className="mt-4 rounded-card border border-line bg-surface p-4">
        <h2 id="android-h" className="font-display text-xl font-extrabold uppercase">On Android</h2>
        <ol className="mt-3 space-y-2.5 text-[15px]">
          <Step n={1}>Open <strong>eksusportshub.com.ng</strong> in <strong>Chrome</strong> (Samsung Internet and Edge work too).</Step>
          <Step n={2}>Tap <strong>Install</strong> if a prompt appears, or the button at the top of this page.</Step>
          <Step n={3}>Otherwise open the browser menu (<strong>⋮</strong>) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</Step>
          <Step n={4}>Confirm with <strong>Install</strong>. EKSU Sports Hub appears in your app drawer and Home Screen.</Step>
        </ol>
      </section>

      <section aria-labelledby="desktop-h" className="mt-4 rounded-card border border-line bg-surface p-4">
        <h2 id="desktop-h" className="font-display text-xl font-extrabold uppercase">On a laptop or desktop</h2>
        <p className="mt-2 text-[15px]">
          In Chrome or Edge, click the install icon at the right of the address bar, or open the browser menu and choose <strong>Install EKSU Sports Hub</strong>.
        </p>
      </section>

      <section aria-labelledby="faq-h" className="mt-6 space-y-4 text-[15px] leading-relaxed">
        <h2 id="faq-h" className="font-display text-xl font-extrabold uppercase">Questions</h2>
        <div>
          <h3 className="font-bold">Is there an EKSU live score app?</h3>
          <p>Yes. EKSU Sports Hub is a live-score web app for EKSU football. Install it from this website using the steps above.</p>
        </div>
        <div>
          <h3 className="font-bold">Is it on the Play Store or App Store?</h3>
          <p>No. It installs from the website instead, which keeps it small and always up to date.</p>
        </div>
        <div>
          <h3 className="font-bold">Is it free?</h3>
          <p>Yes, EKSU Sports Hub is free to use.</p>
        </div>
        <div>
          <h3 className="font-bold">What can I follow?</h3>
          <p>
            <Link href="/live" className="text-brand-fg underline">Live scores</Link>, <Link href="/fixtures" className="text-brand-fg underline">fixtures</Link>,{" "}
            <Link href="/results" className="text-brand-fg underline">results</Link>, <Link href="/table" className="text-brand-fg underline">tables</Link>,{" "}
            <Link href="/competitions" className="text-brand-fg underline">competitions</Link>, <Link href="/players" className="text-brand-fg underline">player profiles</Link> and{" "}
            <Link href="/news" className="text-brand-fg underline">sports news</Link>. Follow a team or match to get notifications for goals and results.
          </p>
        </div>
        <div>
          <h3 className="font-bold">Is it an official university app?</h3>
          <p>
            EKSU Sports Hub is an independent sports website and is not an official website or app of Ekiti State University.{" "}
            <Link href="/about" className="text-brand-fg underline">About EKSU Sports Hub</Link>.
          </p>
        </div>
      </section>
    </article>
  );
}
