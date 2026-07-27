import { ImageResponse } from "next/og";

import { ANSWER_YES, getChicheBySlug } from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";

function legendeGroupe(relevés: number): string {
  if (relevés === 0) return "Réponds en un tap — aucun compte";
  if (relevés === 1) return "1 personne a déjà relevé";
  return `${relevés} personnes ont déjà relevé`;
}

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Un chiche à relever";

/**
 * Image OG générée dynamiquement avec la question dessus (§4).
 *
 * Volontairement sans emoji ni police distante : Satori ne rend les emoji
 * qu'en allant chercher une police sur le réseau, ce qui ajoute un point de
 * défaillance sur la surface la plus critique du produit. Le pois chiche est
 * donc un tracé SVG, qui ne dépend de rien.
 */
export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Le try englobe `publicClient()` : il lève si les variables d'environnement
  // manquent, et un 500 ici viderait l'aperçu du lien partagé — exactement le
  // risque « critique » du §12. Mieux vaut une image générique.
  let chiche: Awaited<ReturnType<typeof getChicheBySlug>> = null;
  try {
    chiche = await getChicheBySlug(publicClient(), slug);
  } catch {
    chiche = null;
  }

  const title = chiche?.title ?? "Un chiche t'attend";
  const destinataire = chiche?.config?.destinataire?.trim();

  // Sur un 1-to-1, l'aperçu s'adresse à quelqu'un : le compteur n'a pas de
  // sens, le prénom si.
  const pied =
    chiche?.type === "one_to_one"
      ? destinataire
        ? `Pour ${destinataire}`
        : "Rien que pour toi"
      : legendeGroupe(
          chiche?.responses.filter((r) => r.answer === ANSWER_YES).length ?? 0,
        );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#fdf8ef",
          padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 64 64">
            <path
              d="M32 5c-3.7 0-6.3 2.3-7.9 4.9C13.3 12.7 5.5 22.2 5.5 33.5 5.5 46.9 17.4 58 32 58s26.5-11.1 26.5-24.5c0-11.3-7.8-20.8-18.6-23.6C38.3 7.3 35.7 5 32 5z"
              fill="#d9b382"
            />
          </svg>
          <span style={{ fontSize: 40, fontWeight: 700, color: "#8a6a3b" }}>
            Chiche
          </span>
        </div>

        <div
          style={{
            display: "flex",
            fontSize: title.length > 70 ? 60 : 76,
            fontWeight: 700,
            color: "#2b2118",
            lineHeight: 1.15,
          }}
        >
          {title}
        </div>

        <div style={{ display: "flex", fontSize: 34, color: "#7a6a58" }}>
          {pied}
        </div>
      </div>
    ),
    size,
  );
}
