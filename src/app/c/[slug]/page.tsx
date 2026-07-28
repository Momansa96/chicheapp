import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Repondre } from "@/components/Repondre";
import { chicheUrl } from "@/lib/site";
import { descripteur } from "@/lib/types-chiche";

import { loadChiche } from "./data";

/**
 * Revalidation courte plutôt que `force-dynamic`.
 *
 * `force-dynamic` émettait `cache-control: no-store`, que les crawilers
 * d'aperçu digèrent mal — et l'aperçu est le premier facteur de conversion
 * (§4). Dix secondes ne coûtent rien à la preuve sociale : la page est
 * identique pour tout le monde (aucune session), et le compteur vu par le
 * répondant est de toute façon rafraîchi côté client toutes les 5 s.
 */
export const revalidate = 10;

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
    // Surtout PAS de `robots: noindex` ici : les crawlers Facebook et WhatsApp
    // le respectent et refusent alors de produire le moindre aperçu — le lien
    // partagé s'affiche nu, ce qui tue la conversion à la racine (§12).
    //
    // On vise donc uniquement Googlebot, qui lit sa propre balise et que les
    // crawlers d'aperçu ignorent. Un chiche reste ainsi hors des moteurs de
    // recherche, et sa confidentialité repose sur ce qui la porte vraiment :
    // les 64 bits d'entropie du slug (§5).
    robots: { googleBot: { index: false, follow: false } },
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
