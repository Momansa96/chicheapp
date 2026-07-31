import type { Metadata } from "next";
import Link from "next/link";

import { ActiverNotifications } from "@/components/ActiverNotifications";
import { InstallerApp } from "@/components/InstallerApp";
import { ListeChiches, type ChicheListe } from "@/components/ListeChiches";
import { PoisChiche } from "@/components/PoisChiche";
import {
  ANSWER_YES,
  type ChicheConfig,
  type ChicheStatus,
  type ChicheType,
} from "@/lib/chiche";
import { ancienneté } from "@/lib/format";
import { chicheUrl } from "@/lib/site";
import { estAdmin } from "@/lib/stats";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes chiches",
  robots: { index: false, follow: false },
};

type ChicheRow = {
  slug: string;
  title: string;
  type: ChicheType;
  config: ChicheConfig | null;
  status: ChicheStatus;
  created_at: string;
  seen_at: string | null;
  responses: { answer: string; created_at: string }[];
};

/**
 * Dernière chose qui s'est passée sur un chiche : la réponse la plus récente,
 * ou sa création s'il n'en a aucune.
 *
 * En millisecondes, et pas en chaîne ISO : Postgres tronque les zéros de fin
 * des fractions de seconde, et comparer « .78 » à « .789 » de tête est le
 * genre de raisonnement qu'on ne veut pas relire dans six mois.
 */
function derniereActivite(chiche: ChicheRow): number {
  return chiche.responses.reduce(
    (max, r) => Math.max(max, Date.parse(r.created_at)),
    Date.parse(chiche.created_at),
  );
}

/**
 * Réponses arrivées depuis la dernière consultation du chiche (migration 0012).
 *
 * Un refus est une nouvelle comme une autre : on compte les réponses, pas les
 * relevés. `seen_at` nul vaut « jamais ouvert », donc tout est nouveau.
 */
function nouvelles(chiche: ChicheRow): number {
  if (!chiche.seen_at) return chiche.responses.length;
  const vu = Date.parse(chiche.seen_at);
  return chiche.responses.filter((r) => Date.parse(r.created_at) > vu).length;
}

/**
 * Les chiches de l'initiateur, prêts à afficher.
 *
 * Hors du composant, et pas seulement par propreté : `Date.now()` appelé dans
 * le corps d'un composant est un appel impur, que le compilateur React refuse.
 * La règle vise le rendu client, où une re-exécution donnerait un résultat
 * différent ; ici le composant est serveur et rendu une fois par requête, mais
 * l'exception se déclare mal — autant sortir le chargement, qui n'a de toute
 * façon rien à faire dans le rendu.
 */
async function chargerChiches(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<ChicheListe[]> {
  // RLS fait le filtrage : « owner reads own challenges » restreint déjà à
  // owner_id = auth.uid(), inutile de le répéter ici.
  const { data } = await supabase
    .from("challenges")
    .select(
      "slug, title, type, config, status, created_at, seen_at, responses(answer, created_at)",
    )
    // Tri de repli seulement : l'ordre réel est celui de la dernière activité,
    // que SQL ne saurait donner sans agréger les réponses. `sort` est stable,
    // donc deux chiches sans activité gardent cet ordre-ci.
    .order("created_at", { ascending: false });

  // Par dernière activité, et non par création : un chiche lancé il y a trois
  // semaines qui reçoit une réponse ce matin est ce qu'on vient regarder, or
  // il était enfoui en bas de liste.
  const lignes = ((data ?? []) as ChicheRow[])
    .map((c) => ({ chiche: c, activite: derniereActivite(c) }))
    .sort((a, b) => b.activite - a.activite);

  const maintenant = Date.now();

  // La liste est interactive (menu d'actions, suppression avec annulation),
  // donc cliente — mais la date et l'URL restent calculées ici : voir le
  // commentaire de `ChicheListe`.
  return lignes.map(({ chiche: c, activite }) => ({
    slug: c.slug,
    titre: c.title,
    // Le type décide si la modification propose le prénom du destinataire :
    // c'est `types-chiche.ts` qui sait ce qui distingue un type d'un autre,
    // pas la présence de la clé dans `config`.
    type: c.type,
    // Brute : l'emoji et le destinataire s'en extraient à l'affichage, et la
    // modification doit pouvoir la réécrire sans en perdre une clé.
    config: c.config ?? {},
    // La date de l'activité, pas celle de la création : c'est elle qui donne
    // l'ordre de la liste, l'afficher est ce qui rend cet ordre lisible.
    dateLabel: ancienneté(activite, maintenant),
    url: chicheUrl(c.slug),
    status: c.status,
    releves: c.responses.filter((r) => r.answer === ANSWER_YES).length,
    reponses: c.responses.length,
    nonLus: nouvelles(c),
  }));
}

export default async function MesChiches() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return <AucuneSession />;

  const [chiches, admin] = await Promise.all([
    chargerChiches(supabase),
    estAdmin(supabase),
  ]);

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

      <div className="flex flex-col items-center gap-3">
        {/* Écran de fondateur, chiffres globaux : il n'a rien à faire sous les
            yeux d'un utilisateur ordinaire. Cacher le lien n'est pas la
            sécurité — celle-ci est dans le corps de `stats_globales()`
            (migration 0013), qui refuse quiconque n'est pas dans `admins`.
            Bouton et non lien texte : il était noyé sous la liste, au même
            gris que « Mon compte », et se cherchait à chaque fois. */}
        {admin && (
          <Link
            href="/app/stats"
            className="rounded-full border border-pois-fort px-6 py-3 text-sm font-semibold text-pois-fort"
          >
            Statistiques
          </Link>
        )}

        <Link
          href="/app/compte"
          className="text-sm text-muted underline-offset-4 hover:underline"
        >
          {user.is_anonymous ? "Créer mon compte" : "Mon compte"}
        </Link>
      </div>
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
        {/* Cet écran est justement celui de la PWA fraîchement installée : le
            sortir vers `/` la ferait basculer dans le navigateur. */}
        <Link
          href="/app/lancer"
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
