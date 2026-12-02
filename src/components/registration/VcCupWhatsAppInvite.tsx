import { WhatsAppLogo } from "@/components/ui/brand-icons";

export const VC_CUP_WHATSAPP_URL = "https://chat.whatsapp.com/KbGQQiSvRzp8H4YagOANOt?s=cl&p=i&iam=2";

export function VcCupWhatsAppInvite({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <a
        href={VC_CUP_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-accent-400 underline decoration-accent-400/60 underline-offset-4 hover:text-accent-300"
      >
        <WhatsAppLogo size={18} />
        Join the official VC Cup WhatsApp group
      </a>
    );
  }

  return (
    <section className="rounded-card border border-win/40 bg-win/10 p-4 sm:p-5">
      <h2 className="font-display text-lg font-extrabold uppercase">VC Cup — Official WhatsApp Group</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-muted">
        Faculty representatives and participants are encouraged to join the VC Cup WhatsApp group for tournament announcements, registration updates and important information.
      </p>
      <a
        href={VC_CUP_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-win px-5 py-3 text-center text-sm font-bold text-white shadow-sm hover:brightness-95 sm:w-auto"
      >
        <WhatsAppLogo size={20} />
        Join VC Cup WhatsApp Group
      </a>
    </section>
  );
}
