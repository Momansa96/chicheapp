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
const CHICHE = "#b87d24";
const POIS_FORT = "#75592f";
const ENCRE = "#2b2118";
const MUET = "#6b5c4a";

// Mêmes tracés que src/components/PoisChiche.tsx.
const POIS_PATH =
  "M36.4 4.1c-3-1-6.1.3-8.1 3.2C15.4 10.3 5.6 20.9 5.6 33.6 5.6 47.2 17.3 58.7 31.9 58.7c15.1 0 27.1-11.3 27.1-25.4 0-11.2-7.5-20.7-18.1-24.1-.6-2.7-2.1-4.4-4.5-5.1z";
const POIS_OMBRE =
  "M5.6 33.6C5.6 47.2 17.3 58.7 31.9 58.7 47 58.7 59 47.4 59 33.3 58.2 47 46.6 56.2 31.9 56.2 17.2 56.2 6.4 47 5.6 33.6z";
const POIS_REFLET =
  "M28.3 7.3C15.4 10.3 5.6 20.9 5.6 33.6c3.6-10.9 10.6-18.4 21-22.6z";

/**
 * La mascotte complète, clin d'œil compris — réservée à la marque en tête de
 * carte. Les deux autres pois chiches de l'image restent des silhouettes nues :
 * l'un est à 14 % d'opacité, l'autre fait 26 px, et dans les deux cas le
 * modelé ne se verrait pas.
 */
function Mascotte({ taille, teinte }: { taille: number; teinte: string }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 64 64">
      <path d={POIS_PATH} fill={teinte} />
      <path d={POIS_OMBRE} fill="#000" fillOpacity={0.12} />
      <path d={POIS_REFLET} fill="#fff" fillOpacity={0.34} />
      <circle cx="24.4" cy="31.4" r="3.1" fill={CREME} />
      <path
        d="M35.4 32.6c1.8-2.9 6.3-2.9 8.1 0"
        fill="none"
        stroke={CREME}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M25.2 40.2c3.4 4.8 11.1 4.8 14.5-.9"
        fill="none"
        stroke={CREME}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
          <Mascotte taille={76} teinte={CHICHE} />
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
