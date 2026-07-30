import type { Metadata } from "next";
import Link from "next/link";

import { ActiverNotifications } from "@/components/ActiverNotifications";
import { InstallerApp } from "@/components/InstallerApp";
import { ListeChiches, type ChicheListe } from "@/components/ListeChiches";
import { PoisChiche } from "@/components/PoisChiche";
import { ANSWER_YES, type ChicheConfig, type ChicheStatus } from "@/lib/chiche";
import { chicheUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { destinataireDe, emojiDe } from "@/lib/types-chiche";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes chiches",
  robots: { index: false, follow: false },
};

type ChicheRow = {
  slug: string;
  title: string;
  config: ChicheConfig | null;
  status: ChicheStatus;
  created_at: string;
  seen_at: string | null;
  responses: { answer: string; created_at: string }[];
};

const dateCourte = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
});

/**
 * Réponses arrivées depuis la dernière consultation du chiche (migration 0012).
 *
 * Un refus est une nouvelle comme une autre : on compte les réponses, pas les
 * relevés. `seen_at` nul vaut « jamais ouvert », donc tout est nouveau.
 * Comparaison sur des dates et non sur les chaînes ISO : Postgres tronque les
 * zéros de fin des fractions de seconde, et comparer « .78 » à « .789 » de
 * tête est le genre de raisonnement qu'on ne veut pas relire dans six mois.
 */
function nouvelles(chiche: ChicheRow): number {
  if (!chiche.seen_at) return chiche.responses.length;
  const vu = Date.parse(chiche.seen_at);
  return chiche.responses.filter((r) => Date.parse(r.created_at) > vu).length;
}

export default async function MesChiches() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return <AucuneSession />;

  // RLS fait le filtrage : « owner reads own challenges » restreint déjà à
  // owner_id = auth.uid(), inutile de le répéter ici.
  const { data } = await supabase
    .from("challenges")
    .select(
      "slug, title, config, status, created_at, seen_at, responses(answer, created_at)",
    )
    .order("created_at", { ascending: false });

  // La liste est interactive (menu d'actions, suppression avec annulation),
  // donc cliente — mais la date et l'URL restent calculées ici : voir le
  // commentaire de `ChicheListe`.
  const chiches: ChicheListe[] = ((data ?? []) as ChicheRow[]).map((c) => ({
    slug: c.slug,
    titre: c.title,
    emoji: emojiDe(c.config),
    destinataire: destinataireDe(c.config),
    dateLabel: dateCourte.format(new Date(c.created_at)),
    url: chicheUrl(c.slug),
    status: c.status,
    releves: c.responses.filter((r) => r.answer === ANSWER_YES).length,
    reponses: c.responses.length,
    nonLus: nouvelles(c),
  }));

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-8">
      <h1 className="text-2xl font-bold">Mes chiches</h1>

      {/* L'installation puis les notifications se proposent une fois la valeur
          livrée, jamais sur le premier écran — et le prompt Android exige de
          toute façon d'être dans le scope du manifest, donc ici (§8 étape 6,
          §9). */}
      {chiches.length > 0 && (
        <>
          <InstallerApp />
          <ActiverNotifications />
        </>
      )}

      {user.is_anonymous && chiches.length > 0 && (
        <Link
          href="/app/compte"
          className="rounded-2xl border border-pois bg-surface px-4 py-3 text-sm"
        >
          <strong className="font-semibold">Tes chiches ne vivent que dans ce navigateur.</strong>{" "}
          <span className="text-muted">
            Crée ton compte pour les retrouver partout, même après avoir installé
            l&apos;app.
          </span>
        </Link>
      )}

      <ListeChiches chiches={chiches} />

      <Link
        href="/app/compte"
        className="text-center text-sm text-muted underline-offset-4 hover:underline"
      >
        {user.is_anonymous ? "Créer mon compte" : "Mon compte"}
      </Link>
    </main>
  );
}

/**
 * Aucun utilisateur du tout : typiquement la PWA fraîchement installée sur iOS,
 * dont le stockage est séparé de Safari (§9). Les chiches déjà lancés ne sont
 * pas perdus — ils se retrouvent par le lien de résultats, ou en se connectant.
 */
function AucuneSession() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-12 text-center">
      <PoisChiche className="h-20 w-20 text-chiche/45" />
      <h1 className="text-xl font-bold">Rien à afficher ici</h1>
      <p className="text-sm text-muted">
        Lance un chiche, ou connecte-toi pour retrouver ceux que tu as déjà lancés.
      </p>
      <div className="mt-2 flex flex-col gap-3">
        <Link
          href="/"
          className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background"
        >
          Lance un chiche
        </Link>
        <Link
          href="/app/compte"
          className="rounded-full border border-pois-fort px-6 py-3 font-semibold text-pois-fort"
        >
          Me connecter
        </Link>
      </div>
    </main>
  );
}
