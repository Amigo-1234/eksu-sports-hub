import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAILS, CONTACT_PHONES, whatsappLink } from "@/lib/ads";
import { SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = {
  title: `Privacy policy | ${SITE_NAME}`,
  description: "What EKSU Sports Hub collects, why, who it is shared with, cookies and advertising, and your rights under the Nigeria Data Protection Act 2023.",
  alternates: { canonical: "/privacy" },
};

const UPDATED = "20 December 2026";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="space-y-2">
      <h2 id={`${id}-h`} className="font-display text-xl font-extrabold tracking-[0.01em] uppercase">
        {title}
      </h2>
      <div className="space-y-2 text-[15px] leading-relaxed text-ink">{children}</div>
    </section>
  );
}

/** Privacy policy: written from what the site actually stores (keep it in step with new features). */
export default function PrivacyPage() {
  return (
    <article className="max-w-3xl space-y-7 pt-2 pb-6 sm:pt-4">
      <header>
        <p className="text-xs font-bold tracking-[0.18em] text-ink-muted uppercase">EKSU Sports Hub</p>
        <h1 className="mt-1 font-display text-3xl leading-none font-extrabold uppercase sm:text-4xl">Privacy policy</h1>
        <p className="mt-2 text-sm text-ink-muted">Last updated {UPDATED}</p>
        <p className="mt-3 text-[15px] leading-relaxed">
          EKSU Sports Hub (&ldquo;we&rdquo;) runs eksusportshub.com.ng: live scores, fixtures, tables, team and player profiles, news, the Fan Zone and the
          Prediction League for Ekiti State University football. This page explains what we collect, why, who we share it with and the choices you have.
          We follow the Nigeria Data Protection Act 2023 (NDPA). <b>We do not sell your personal data.</b>
        </p>
      </header>

      <Section id="collect" title="What we collect">
        <p>
          <b>Your name on the site.</b> When you first visit we ask what to call you. You can also add an email address or phone number, which is optional.
          We store it with an anonymous ID for your browser, the dates you visited and how many days you have visited.
        </p>
        <p>
          <b>Fan Zone and Prediction League.</b> Your nickname and what you post or do there: comments, likes, reactions, votes, polls, Player of the Match
          votes, score predictions and the faculty you support. Comments and leaderboards show your nickname only. If you enter a competition with a prize,
          we use the contact you gave us to reach you if you win.
        </p>
        <p>
          <b>Notifications.</b> If you switch on match alerts, your browser&rsquo;s push service gives us a technical address to send them to, and we store
          the teams and matches you follow, your device type (for example Android or iPhone) and whether the site is installed on your home screen.
        </p>
        <p>
          <b>Team and player registrations.</b> When a team registers for a competition we collect what the organisers need to check eligibility: players&rsquo;
          full names, matriculation numbers, faculty, department, position, shirt number, captain, a team representative&rsquo;s name and phone number, and
          optional passport photos or student ID documents. <b>Matriculation numbers, phone numbers and documents are never shown publicly.</b> Documents are
          stored privately and only the Sports Directorate can open them.
        </p>
        <p>
          <b>Match operator applications.</b> Name, contact details and the results of the practice test, used to choose match operators.
        </p>
        <p>
          <b>Public player profiles.</b> For players in a registered squad we publish their name, jersey name, team, shirt number, position and statistics from
          official match records. A player can ask us to hide their profile at any time.
        </p>
        <p>
          <b>Technical information.</b> Our hosting providers keep standard server logs (such as IP address, browser and the page requested) to keep the site
          secure and working. We do not use analytics trackers.
        </p>
      </Section>

      <Section id="cookies" title="Cookies and storage on your device">
        <p>We use a small number of first-party cookies and browser storage that the site needs to work:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>eksu_alerts</b>: an anonymous ID for your browser, so your name, follows, reactions and predictions stay yours.
          </li>
          <li>
            <b>eksu-theme</b>: remembers light or dark mode.
          </li>
          <li>Browser storage: remembers settings such as your teams, that you have seen the welcome screen, and sound preferences.</li>
        </ul>
        <p>Advertising partners may set their own cookies, as explained below.</p>
      </Section>

      <Section id="ads" title="Advertising">
        <p>
          We show adverts to keep the site free. Our ads are provided by Google AdSense. Third-party vendors, including Google, use cookies to serve ads based on
          your previous visits to this and other websites. Google&rsquo;s use of advertising cookies enables it and its partners to serve ads to you based on your
          visits to this site and other sites on the internet.
        </p>
        <p>
          You can turn off personalised advertising in{" "}
          <a href="https://adssettings.google.com" className="font-semibold text-brand-fg underline" target="_blank" rel="noopener noreferrer">
            Google Ads Settings
          </a>
          , and learn more about how Google uses information from sites that use its services at{" "}
          <a href="https://policies.google.com/technologies/partner-sites" className="font-semibold text-brand-fg underline" target="_blank" rel="noopener noreferrer">
            policies.google.com/technologies/partner-sites
          </a>
          . You can also opt out of some third-party vendors&rsquo; use of cookies for personalised advertising at{" "}
          <a href="https://www.aboutads.info/choices" className="font-semibold text-brand-fg underline" target="_blank" rel="noopener noreferrer">
            aboutads.info
          </a>
          .
        </p>
        <p>We never show betting or gambling adverts, and adverts never appear inside live scores or line-ups.</p>
      </Section>

      <Section id="use" title="How we use it">
        <ul className="list-disc space-y-1 pl-5">
          <li>To run the site&rsquo;s features: live match alerts, the Fan Zone, predictions, leaderboards and your followed teams.</li>
          <li>To process competition registrations and check player eligibility with the Sports Directorate and organisers.</li>
          <li>To contact prize winners and people who asked us to get in touch.</li>
          <li>To keep the site safe: preventing spam, duplicate entries and abuse.</li>
          <li>
            To count our audience in anonymous totals (for example &ldquo;1,000 visitors this month&rdquo;) for sponsors. Sponsors never receive anyone&rsquo;s
            personal details.
          </li>
        </ul>
      </Section>

      <Section id="share" title="Who we share it with">
        <p>We share personal data only with the service providers that run the site for us, and only what they need:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Supabase</b>: our database (servers in London, United Kingdom).
          </li>
          <li>
            <b>Render</b>: our web hosting (servers in Frankfurt, Germany).
          </li>
          <li>
            <b>Google</b>: advertising (AdSense). Our editors also use Google Gemini to draft news from official match records and the photos they upload, to copy fixtures from
            posters, and to word captions and announcements; visitors&rsquo; personal details and what you type into Search are not sent.
          </li>
          <li>
            <b>Browser push services</b> (such as Google, Apple and Mozilla) to deliver the alerts you switched on.
          </li>
          <li>
            <b>Competition organisers and the EKSU Sports Directorate</b>, for team and player registrations.
          </li>
        </ul>
        <p>We may also disclose information when the law requires it. Some of these providers store data outside Nigeria, with safeguards required by the NDPA.</p>
      </Section>

      <Section id="keep" title="How long we keep it">
        <p>
          We keep personal data only as long as we need it for the purposes above, then delete or anonymise it. Match records and statistics are kept as part of
          the competition history. You can ask us to delete your data at any time.
        </p>
      </Section>

      <Section id="rights" title="Your rights">
        <p>Under the NDPA you can ask us to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>see the personal data we hold about you;</li>
          <li>correct it if it is wrong;</li>
          <li>delete it, or hide your public player profile;</li>
          <li>stop using it for a purpose you object to, or withdraw consent you gave;</li>
          <li>receive a copy of data you gave us.</li>
        </ul>
        <p>
          If you are not happy with how we handle your data, you can complain to the Nigeria Data Protection Commission (NDPC).
        </p>
      </Section>

      <Section id="security" title="Security">
        <p>
          Data is sent over encrypted connections. Access to registration details, documents and admin tools is limited to authorised staff, and changes are
          logged.
        </p>
      </Section>

      <Section id="contact" title="Contact us">
        <p>For privacy questions or requests (to see, correct or delete your data, or hide a player profile), contact the EKSU Sports Hub team:</p>
        <ul className="list-disc space-y-1 pl-5">
          {CONTACT_PHONES.map((p) => (
            <li key={p}>
              Call or WhatsApp{" "}
              <a href={whatsappLink(p)} className="font-semibold text-brand-fg underline" target="_blank" rel="noopener noreferrer">
                {p}
              </a>
            </li>
          ))}
          {CONTACT_EMAILS.map((e) => (
            <li key={e}>
              Email{" "}
              <a href={`mailto:${e}`} className="font-semibold text-brand-fg underline">
                {e}
              </a>
            </li>
          ))}
        </ul>
        <p>
          We may update this policy when the site changes; the date at the top shows the latest version. See also{" "}
          <Link href="/about" className="font-semibold text-brand-fg underline">
            About EKSU Sports Hub
          </Link>
          .
        </p>
      </Section>
    </article>
  );
}
