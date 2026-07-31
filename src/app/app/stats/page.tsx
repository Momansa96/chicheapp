import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TableauStats } from "@/components/TableauStats";
import { lireStats } from "@/lib/stats";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Statistiques",
  robots: { index: false, follow: false },
};

/**
 * Tableau de bord de fondateur (plan-stats.md). Chiffres globaux, tous
 * utilisateurs confondus — ce n'est pas une fonctionnalité produit.
 *
 * Le contrôle d'accès est en base, dans le corps de `stats_globales()`
 * (migration 0013), et pas ici : cette page rend ce que la fonction veut bien
 * lui donner. Cacher le lien vers `/app/stats` sur le tableau de bord ne serait
 * que de la propreté — l'URL, elle, se devine.
 *
 * `notFound()` plutôt qu'un « accès refusé » : un écran qui s'annonce est un
 * écran qu'on cherche à ouvrir. Et `/app/app/not-found.tsx` existe déjà, dont
 * les boutons restent dans le scope de l'app installée.
 *
 * Sous `/app`, donc dans le scope du service worker — sans risque de chiffres
 * périmés : celui-ci est en réseau d'abord, le cache n'est qu'un filet hors
 * ligne.
 */
export default async function Statistiques() {
  const supabase = await createClient();
  const stats = await lireStats(supabase);

  if (!stats) notFound();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-8">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-bold">Statistiques</h1>
        <Link
          href="/app"
          className="text-sm text-muted underline-offset-4 hover:underline"
        >
          Mes chiches
        </Link>
      </div>

      <TableauStats stats={stats} />
    </main>
  );
}
