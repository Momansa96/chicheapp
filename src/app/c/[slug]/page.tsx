import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Repondre } from "@/components/Repondre";
import { chicheUrl } from "@/lib/site";
import { descripteur } from "@/lib/types-chiche";

import { loadChiche } from "./data";

/**
 * Rendu dynamique obligatoire : le nombre de réponses change en permanence, et
 * un répondant qui voit un compteur périmé perd la preuve sociale — c'est le
 * premier levier de participation (§7).
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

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

  // C'est souvent la seule chose que le destinataire lit avant de décider
  // s'il ouvre — donc le premier facteur de conversion (§4).
  const description = descripteur(chiche.type).accroche(chiche);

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
