import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { SignOut } from "@/components/admin/SignOut";
import { LoginForm } from "@/components/operator/LoginForm";
import { getMediaDeskSession } from "@/lib/media/session";
import crest from "../../../../public/brand/eksu-crest-192.png";

export const metadata: Metadata = { title: "Sign in" };

export default async function MediaDeskLogin({ searchParams }: PageProps<"/media-desk/login">) {
  const session = await getMediaDeskSession();
  if (session.kind === "ok") redirect("/media-desk");
  const next = (await searchParams).next;
  const safeNext = typeof next === "string" && next.startsWith("/media-desk") && !next.startsWith("//") && !next.startsWith("/media-desk/login") ? next : "/media-desk";
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <Image src={crest} alt="" width={40} height={40} />
        <div>
          <p className="text-xs font-bold tracking-widest text-ink-muted uppercase">EKSU Sports Hub</p>
          <h1 className="font-display text-3xl leading-none font-extrabold uppercase">Media desk</h1>
        </div>
      </div>
      {session.kind === "unconfigured" ? (
        <p role="alert" className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">The media desk is not available on this deployment.</p>
      ) : session.kind === "forbidden" || session.kind === "deactivated" ? (
        <div className="space-y-4">
          <p role="alert" className="rounded-lg border border-loss/40 bg-live-soft px-3 py-2 text-sm text-loss">
            You are signed in as <strong>{session.identity.email}</strong>, which is not a team media account
            {session.kind === "deactivated" ? " (this account is suspended)" : ""}. Ask an EKSU Sports Hub administrator for access.
          </p>
          <SignOut />
        </div>
      ) : (
        <LoginForm next={safeNext} />
      )}
      <p className="mt-6 text-xs text-ink-muted">For team media representatives invited by EKSU Sports Hub. There is no public sign-up.</p>
    </main>
  );
}
