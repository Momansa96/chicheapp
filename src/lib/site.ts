/**
 * URL absolue du site. Indispensable : les balises OpenGraph doivent porter des
 * URLs absolues, sinon le crawler WhatsApp n'affiche pas l'image (§4).
 */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;

  return "http://localhost:3000";
}

/** URL publique d'un chiche — celle qu'on colle dans WhatsApp. */
export function chicheUrl(slug: string): string {
  return `${siteUrl()}/c/${slug}`;
}
