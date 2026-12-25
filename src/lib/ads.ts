/**
 * Google AdSense settings (public values, not secrets). Set on Render:
 *   NEXT_PUBLIC_ADSENSE_CLIENT = ca-pub-XXXXXXXXXXXXXXXX   (your publisher id)
 *   NEXT_PUBLIC_ADSENSE_SLOT   = 1234567890               (one responsive display ad unit)
 * With no client set, no ad code loads and /ads.txt returns 404.
 */
// EKSU Sports Hub's AdSense account (public values; env vars can override them).
const client = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "").trim() || "ca-pub-5330784001821858";
const slot = (process.env.NEXT_PUBLIC_ADSENSE_SLOT ?? "").trim() || "3464283341";

export const ADSENSE_CLIENT = /^ca-pub-\d{10,20}$/.test(client) ? client : null;
/**
 * In-page ad units. While AdSense is still reviewing the site ("Getting ready") Google
 * fills them with blank space (a 390 × 390 px gap on phones), so they stay off until
 * the account is approved: then set NEXT_PUBLIC_ADSENSE_SLOTS=on on Render (or flip
 * the default here). The site-wide AdSense script, which the review needs, always loads.
 */
const slotsOn = (process.env.NEXT_PUBLIC_ADSENSE_SLOTS ?? "off").trim().toLowerCase() === "on";
export const ADSENSE_SLOT = ADSENSE_CLIENT && slotsOn && /^\d{6,20}$/.test(slot) ? slot : null;

/** Public contacts for privacy and site requests (shown on /privacy). */
export const CONTACT_PHONES = ["0705 151 6542", "0707 412 7197"] as const;
export const CONTACT_EMAILS = ["olamidesamson841@gmail.com", "idrismuftau200@gmail.com"] as const;
/** 0705… → 234705… for WhatsApp links. */
export const whatsappLink = (phone: string) => `https://wa.me/234${phone.replace(/\D/g, "").replace(/^0/, "")}`;
