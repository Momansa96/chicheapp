/**
 * URL absolue du site. Indispensable : les balises OpenGraph doivent porter des
 * URLs absolues, sinon le crawler WhatsApp n'affiche pas l'image (§4).
 */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  // En production, le domaine stable. Ailleurs — preview, branche — l'URL du
  // déploiement courant : sur un preview, pointer vers la production
  // produirait des liens partagés qui n'existent pas encore, alors que c'est
  // précisément là qu'on teste l'aperçu WhatsApp.
  const vercel =
    process.env.VERCEL_ENV === "production"
      ? (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL)
      : (process.env.VERCEL_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL);

  if (vercel) return `https://${vercel}`;

  return "http://localhost:3000";
}

/** URL publique d'un chiche — celle qu'on colle dans WhatsApp. */
export function chicheUrl(slug: string): string {
  return `${siteUrl()}/c/${slug}`;
}
