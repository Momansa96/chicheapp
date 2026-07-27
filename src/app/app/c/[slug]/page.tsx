import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PartagerBouton } from "@/components/PartagerBouton";
import { SuiviRealtime } from "@/components/SuiviRealtime";
import type { ChicheConfig, ChicheType, OwnerResponse } from "@/lib/chiche";
import { chicheUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ slug: string }> };

type DetailRow = {
  id: string;
  title: string;
  type: ChicheType;
  config: ChicheConfig | null;
  responses: { display_name: string; answer: string; created_at: string }[];
};

/**
 * Détail d'un chiche pour son initiateur *authentifié*.
 *
 * Contrairement à `/r/[slug]`, cet écran ne prend aucun secret dans l'URL :
 * l'accès est porté par la session et RLS. Les deux coexistent volontairement,
 * ils répondent à deux situations différentes (§6).
 */
export default async function DetailChiche({ params }: Props) {
  const { slug } = await params;
  const supabase = await createClient();

  // Pas de filtre sur owner_id : « owner reads own challenges » le fait déjà.
  // Un slug qui ne t'appartient pas ne renvoie simplement aucune ligne.
  const { data } = await supabase
    .from("challenges")
    .select("id, title, type, config, responses(display_name, answer, created_at)")
    .eq("slug", slug)
    .maybeSingle();

  if (!data) notFound();

  const chiche = data as DetailRow;
  const responses: OwnerResponse[] = chiche.responses
    .map((r) => ({
      name: r.display_name,
      answer: r.answer,
      created_at: r.created_at,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const destinataire = chiche.config?.destinataire?.trim() || undefined;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-7 px-5 py-8">
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="text-4xl" role="img" aria-hidden="true">
          {chiche.config?.emoji ?? "🫘"}
        </span>
        <h1 className="text-balance text-xl font-bold leading-snug">{chiche.title}</h1>
        {destinataire && (
          <p className="text-sm text-muted">Pour {destinataire}</p>
        )}
      </header>

      <PartagerBouton
        url={chicheUrl(slug)}
        texte={chiche.title}
        libelle={destinataire ? `Envoyer à ${destinataire}` : "Partager le chiche"}
      />

      <SuiviRealtime
        challengeId={chiche.id}
        initial={responses}
        type={chiche.type}
        destinataire={destinataire}
      />
    </main>
  );
}
