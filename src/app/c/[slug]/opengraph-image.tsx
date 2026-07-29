import { ImageResponse } from "next/og";

import { getChicheBySlug, type PublicChiche } from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";
import { descripteur } from "@/lib/types-chiche";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Un chiche à relever";

// Volontairement la couleur de carte (`--surface`) et non le fond sable de
// l'application : cette image s'affiche dans une conversation WhatsApp, dont
// le fond clair est lui-même un beige (#ece5dd). Le sable s'y fondrait ; le
// blanc chaud s'en détache et fait lire la carte comme une carte.
const CREME = "#fffdf9";
const POIS = "#d9b382";
const POIS_FORT = "#75592f";
const ENCRE = "#2b2118";
const MUET = "#6b5c4a";

const POIS_PATH =
  "M32 5c-3.7 0-6.3 2.3-7.9 4.9C13.3 12.7 5.5 22.2 5.5 33.5 5.5 46.9 17.4 58 32 58s26.5-11.1 26.5-24.5c0-11.3-7.8-20.8-18.6-23.6C38.3 7.3 35.7 5 32 5z";

/**
 * Le titre est saisi librement : il faut que l'image tienne aussi bien pour
 * « Ciné ? » que pour 140 caractères. On descend la taille par paliers, et le
 * clamp à trois lignes garantit qu'aucun débordement n'atteint le pied.
 */
function tailleTitre(longueur: number): number {
  if (longueur <= 32) return 88;
  if (longueur <= 70) return 72;
  if (longueur <= 105) return 58;
  return 48;
}

/**
 * Image OG générée dynamiquement avec la question dessus (§4).
 *
 * Volontairement sans emoji dans le texte ni police distante : Satori ne rend
 * les emoji qu'en allant chercher une police sur le réseau, ce qui ajouterait
 * un point de défaillance sur la surface que le §12 classe « critique ». Le
 * pois chiche est un tracé SVG, qui ne dépend de rien.
 */
export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Le try englobe `publicClient()` : il lève si les variables d'environnement
  // manquent, et un 500 ici viderait l'aperçu du lien partagé.
  let chiche: PublicChiche | null = null;
  try {
    chiche = await getChicheBySlug(publicClient(), slug);
  } catch {
    chiche = null;
  }

  const title = chiche?.title ?? "Un chiche t'attend";
  const pied = chiche
    ? descripteur(chiche.type).legendeApercu(chiche)
    : "Réponds en un tap — aucun compte";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: CREME,
          padding: "68px 80px",
          position: "relative",
        }}
      >
        {/* Pois chiche décoratif, largement débordant : il occupe le vide à
            droite sans jamais concurrencer la lecture du titre. */}
        <div
          style={{
            display: "flex",
            position: "absolute",
            right: -150,
            bottom: -170,
            opacity: 0.14,
          }}
        >
          <svg width="620" height="620" viewBox="0 0 64 64">
            <path d={POIS_PATH} fill={POIS_FORT} />
          </svg>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="56" height="56" viewBox="0 0 64 64">
            <path d={POIS_PATH} fill={POIS} />
          </svg>
          <span style={{ fontSize: 38, fontWeight: 700, color: POIS_FORT }}>
            Chiche
          </span>
        </div>

        <div
          style={{
            // -webkit-box et non flex : c'est ce qui active le clamp de lignes.
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            textOverflow: "ellipsis",
            fontSize: tailleTitre(title.length),
            fontWeight: 700,
            color: ENCRE,
            lineHeight: 1.14,
            maxWidth: 940,
          }}
        >
          {title}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="26" height="26" viewBox="0 0 64 64">
            <path d={POIS_PATH} fill={POIS} />
          </svg>
          <span style={{ fontSize: 32, color: MUET }}>{pied}</span>
        </div>
      </div>
    ),
    {
      ...size,
      // Satori coûte une à deux secondes par génération, et l'aperçu est
      // fabriqué par WhatsApp pendant que l'utilisateur tape son message : si
      // l'image n'est pas prête avant qu'il appuie sur envoyer, le lien part nu.
      // Sans cet en-tête, Next émet `max-age=0, must-revalidate` et l'image est
      // recalculée à chaque appel.
      //
      // Dix minutes de fraîcheur suffisent : seul le compteur peut changer, et
      // WhatsApp fige de toute façon l'aperçu au moment du partage.
      headers: {
        "Cache-Control":
          "public, max-age=0, s-maxage=600, stale-while-revalidate=86400",
      },
    },
  );
}
