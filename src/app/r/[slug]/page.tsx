import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Resultats } from "@/components/Resultats";
import { getResultsByToken } from "@/lib/chiche";
import { chicheUrl } from "@/lib/site";
import { publicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

/** Cet écran contient un secret dans son URL : jamais d'indexation, jamais d'aperçu. */
export const metadata: Metadata = {
  title: "Tes résultats",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
};

/**
 * Résultats de l'initiateur, ouverts par `owner_token` dans l'URL.
 *
 * Volontairement hors de `/app` : c'est le seul écran accessible sans session,
 * et il ne doit jamais tomber sous le scope du service worker de l'Étape 3 —
 * des résultats servis depuis le cache seraient périmés par construction.
 */
export default async function ResultatsPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { t } = await searchParams;

  if (!t) notFound();

  const chiche = await getResultsByToken(publicClient(), slug, t).catch(() => null);
  if (!chiche) notFound();

  return <Resultats initial={chiche} slug={slug} token={t} url={chicheUrl(slug)} />;
}
