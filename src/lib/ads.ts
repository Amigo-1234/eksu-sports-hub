/**
 * Google AdSense settings (public values, not secrets). Set on Render:
 *   NEXT_PUBLIC_ADSENSE_CLIENT = ca-pub-XXXXXXXXXXXXXXXX   (your publisher id)
 *   NEXT_PUBLIC_ADSENSE_SLOT   = 1234567890               (one responsive display ad unit)
 * With no client set, no ad code loads and /ads.txt returns 404.
 */
const client = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "").trim();
const slot = (process.env.NEXT_PUBLIC_ADSENSE_SLOT ?? "").trim();

export const ADSENSE_CLIENT = /^ca-pub-\d{10,20}$/.test(client) ? client : null;
export const ADSENSE_SLOT = ADSENSE_CLIENT && /^\d{6,20}$/.test(slot) ? slot : null;

/** Public contact for privacy requests (phone / WhatsApp). Set NEXT_PUBLIC_CONTACT_PHONE on Render. */
export const CONTACT_PHONE = (process.env.NEXT_PUBLIC_CONTACT_PHONE ?? "").trim() || null;
