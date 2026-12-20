import Link from "next/link";
import { EksuLogo } from "./EksuLogo";
import { OpenOnboardingButton } from "@/components/onboarding/Onboarding";

export function SiteFooter() {
  return (
    <footer className="hidden border-t border-line bg-chrome lg:block">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-5 text-xs text-ink-faint">
        <p className="flex items-center gap-3">
          <EksuLogo plate height={30} />
          <span>
            <span className="font-display text-sm font-extrabold tracking-wide text-ink uppercase">Sports Hub</span>
            <span className="mx-1.5" aria-hidden="true">·</span>Ado-Ekiti
          </span>
        </p>
        <nav aria-label="Footer" className="flex items-center gap-4">
          <Link href="/competitions" className="hover:text-ink">Competitions</Link>
          <Link href="/players" className="hover:text-ink">Players</Link>
          <Link href="/install" className="hover:text-ink">Get the app</Link>
          <Link href="/about" className="hover:text-ink">About</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/register" className="hover:text-ink">Register</Link>
          <Link href="/apply/operator" className="hover:text-ink">Become an operator</Link>
          <OpenOnboardingButton className="hover:text-ink">Install app &amp; alerts</OpenOnboardingButton>
          <span>All times are West Africa Time (WAT).</span>
        </nav>
      </div>
    </footer>
  );
}
