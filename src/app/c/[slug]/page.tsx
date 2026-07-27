import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Repondre } from "@/components/Repondre";
import { ANSWER_YES, type PublicChiche } from "@/lib/chiche";
import { chicheUrl } from "@/lib/site";

import { loadChiche } from "./data";

/**
 * Rendu dynamique obligatoire : le nombre de réponses change en permanence, et
 * un répondant qui voit un compteur périmé perd la preuve sociale — c'est le
 * premier levier de participation (§7).
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

/**
 * Texte de l'aperçu partagé. C'est souvent la seule chose que le destinataire
 * lit avant de décider s'il ouvre — donc le premier facteur de conversion (§4).
 */
function accroche(chiche: PublicChiche): string {
  if (chiche.type === "one_to_one") {
    const destinataire = chiche.config?.destinataire?.trim();
    return destinataire
      ? `Un chiche rien que pour ${destinataire}.`
      : "Un chiche rien que pour toi.";
  }

  const relevés = chiche.responses.filter((r) => r.answer === ANSWER_YES).length;
  if (relevés === 0) return "Réponds en un tap. Aucun compte, aucune appli.";
  if (relevés === 1) return "1 personne a déjà relevé. Et toi ?";
  return `${relevés} personnes ont déjà relevé. Et toi ?`;
}

/**
 * Le crawler WhatsApp n'exécute pas JavaScript : ces balises sont tout ce
 * qu'il voit, et l'aperçu du lien est le premier facteur de conversion (§4).
 * L'image est fournie par le fichier `opengraph-image.tsx` voisin.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const chiche = await loadChiche(slug);

  if (!chiche) {
    return { title: "Chiche introuvable", robots: { index: false } };
  }

  const description = accroche(chiche);

  return {
    title: chiche.title,
    description,
    robots: { index: false }, // un chiche est privé : il se partage, il ne se référence pas
    openGraph: {
      type: "website",
      siteName: "Chiche",
      locale: "fr_FR",
      title: chiche.title,
      description,
      url: chicheUrl(slug),
    },
    twitter: { card: "summary_large_image", title: chiche.title, description },
  };
}

export default async function ChichePage({ params }: Props) {
  const { slug } = await params;
  const chiche = await loadChiche(slug);

  if (!chiche) notFound();

  return <Repondre slug={slug} initial={chiche} />;
}
