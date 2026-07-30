"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  supprimerChiche,
  type ChicheConfig,
  type ChicheStatus,
  type ChicheType,
} from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";
import { destinataireDe, emojiDe } from "@/lib/types-chiche";

import { demandeConfirmation, MenuChiche } from "./MenuChiche";
import { PoisChiche } from "./PoisChiche";

/**
 * Une ligne du tableau de bord.
 *
 * Tout est pré-calculé par le serveur, y compris `dateLabel` et `url` :
 * formater la date ici ferait diverger le rendu serveur (UTC) et le rendu
 * client (fuseau local) sur les chiches créés le soir, et `chicheUrl()` lit
 * `VERCEL_URL`, qui n'est pas exposée au navigateur — appelée côté client elle
 * renverrait des liens vers localhost.
 */
export type ChicheListe = {
  slug: string;
  titre: string;
  /** Décide des champs offerts à la modification — voir `types-chiche.ts`. */
  type: ChicheType;
  /** Brute, et non l'emoji déjà extrait : la modification la réécrit en entier. */
  config: ChicheConfig;
  dateLabel: string;
  url: string;
  status: ChicheStatus;
  releves: number;
  reponses: number;
  /** Réponses arrivées depuis la dernière ouverture du chiche. */
  nonLus: number;
};

/**
 * Ce que la ligne dit vraiment, pour les lecteurs d'écran.
 *
 * Le visuel se résume à un nombre et un point coloré : annoncés tels quels,
 * ils ne veulent rien dire. La pastille surtout — un point sans texte est
 * strictement invisible à l'oreille.
 */
function resume(chiche: ChicheListe): string {
  const releves =
    chiche.releves === 0
      ? "personne n'a relevé"
      : chiche.releves === 1
        ? "1 personne a relevé"
        : `${chiche.releves} personnes ont relevé`;

  if (chiche.nonLus === 0) return releves;
  // Pas « dont » : les non-lus comptent aussi les refus, ils ne sont pas un
  // sous-ensemble des relevés.
  return `${releves}, ${
    chiche.nonLus === 1 ? "1 nouvelle réponse" : `${chiche.nonLus} nouvelles réponses`
  }`;
}

/** Fenêtre d'annulation. Assez pour lire le message, assez court pour ne pas traîner. */
const DELAI_ANNULATION = 5000;

/** Suppression demandée, pas encore partie en base. */
type Differee = { slug: string; timer: ReturnType<typeof setTimeout> };

export function ListeChiches({ chiches: initial }: { chiches: ChicheListe[] }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [chiches, setChiches] = useState(initial);
  const [toast, setToast] = useState<{ texte: string; annuler?: () => void } | null>(null);

  /**
   * Chiches retirés de l'écran mais pas encore de la base.
   *
   * Masquer plutôt que retirer de la liste : la liste, elle, appartient au
   * serveur, qui peut la renvoyer à tout moment (`router.refresh`, retour
   * arrière). Un chiche en attente de suppression y figure encore — le
   * reprendre telle quelle le ferait réapparaître pendant que le message
   * annonce sa suppression. Annuler se réduit alors à démasquer, sans avoir à
   * mémoriser la position d'origine.
   */
  const [masques, setMasques] = useState<string[]>([]);

  // Ajustement pendant le rendu, et non dans un effet, pour ne pas peindre
  // l'ancienne liste avant de la corriger — le motif que React recommande pour
  // un état dérivé d'une prop.
  const [recu, setRecu] = useState(initial);
  if (recu !== initial) {
    setRecu(initial);
    setChiches(initial);
  }

  /**
   * Suppression en attente. Dans une ref et non dans un état : elle doit être
   * lisible depuis le nettoyage d'effet et depuis un `setTimeout`, qui
   * captureraient tous deux un état périmé.
   */
  const differee = useRef<Differee | null>(null);

  /** Exécute la suppression différée s'il y en a une en attente. */
  const executer = useCallback(async () => {
    const d = differee.current;
    if (!d) return;
    differee.current = null;
    clearTimeout(d.timer);
    setToast(null);

    try {
      await supprimerChiche(supabase, d.slug);
      // Le masque reste : c'est la liste fraîche qui fera disparaître la ligne.
      router.refresh();
    } catch (cause) {
      console.error(cause);
      setMasques((prev) => prev.filter((s) => s !== d.slug));
      setToast({ texte: "La suppression n'est pas passée." });
    }
  }, [supabase, router]);

  /**
   * Une suppression différée ne doit jamais rester en suspens.
   *
   * Elle ne tient qu'à un `setTimeout` : quitter l'écran ou passer l'app en
   * arrière-plan — le geste le plus courant sur mobile — le tuerait, et le
   * chiche « supprimé » réapparaîtrait au retour. On vide donc la file à la
   * navigation comme au passage en arrière-plan.
   */
  useEffect(() => {
    const surVisibilite = () => {
      if (document.visibilityState === "hidden") void executer();
    };
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      document.removeEventListener("visibilitychange", surVisibilite);
      void executer();
    };
  }, [executer]);

  /** Chiche vide : on masque tout de suite, on supprime après le délai d'annulation. */
  function supprimerAvecFilet(chiche: ChicheListe) {
    void executer(); // une seule suppression en attente à la fois

    const timer = setTimeout(() => void executer(), DELAI_ANNULATION);
    differee.current = { slug: chiche.slug, timer };
    setMasques((prev) => [...prev, chiche.slug]);

    setToast({
      texte: "Chiche supprimé",
      annuler: () => {
        clearTimeout(timer);
        differee.current = null;
        setMasques((prev) => prev.filter((s) => s !== chiche.slug));
        setToast(null);
      },
    });
  }

  /** Chiche avec réponses : l'utilisateur a confirmé, on n'ajoute pas un second filet. */
  async function supprimerMaintenant(chiche: ChicheListe) {
    setMasques((prev) => [...prev, chiche.slug]);
    try {
      await supprimerChiche(supabase, chiche.slug);
      setToast({ texte: "Chiche supprimé" });
      router.refresh();
    } catch (cause) {
      console.error(cause);
      setMasques((prev) => prev.filter((s) => s !== chiche.slug));
      setToast({ texte: "La suppression n'est pas passée." });
    }
  }

  // Le message sans annulation s'efface seul ; celui qui en porte une est
  // retiré par `executer()` au terme du délai.
  useEffect(() => {
    if (!toast || toast.annuler) return;
    const id = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(id);
  }, [toast]);

  /** Clore fait sortir la ligne de « En cours » : sans un mot, elle a disparu. */
  function changerStatut(chiche: ChicheListe, status: ChicheStatus) {
    setChiches((prev) =>
      prev.map((c) => (c.slug === chiche.slug ? { ...c, status } : c)),
    );
    setToast({
      texte: status === "closed" ? "Chiche clos" : "Chiche rouvert",
    });
  }

  const visibles = chiches.filter((c) => !masques.includes(c.slug));
  const enCours = visibles.filter((c) => c.status !== "closed");
  const termines = visibles.filter((c) => c.status === "closed");

  function appliquerModification(
    chiche: ChicheListe,
    titre: string,
    config: ChicheConfig,
  ) {
    setChiches((prev) =>
      prev.map((c) => (c.slug === chiche.slug ? { ...c, titre, config } : c)),
    );
    setToast({ texte: "Chiche modifié" });
  }

  /** Le filet dépend de ce qu'on perd — voir `demandeConfirmation`. */
  function supprimer(chiche: ChicheListe) {
    if (demandeConfirmation(chiche.reponses)) void supprimerMaintenant(chiche);
    else supprimerAvecFilet(chiche);
  }

  return (
    <>
      {visibles.length === 0 ? (
        <AucunChiche />
      ) : termines.length === 0 ? (
        // Rien de clos : pas de sections, pas de titre. La très grande majorité
        // des tableaux de bord est dans ce cas, et deux en-têtes pour un seul
        // groupe seraient du décor.
        <Groupe
          liste={enCours}
          surStatut={changerStatut}
          surModification={appliquerModification}
          surSuppression={supprimer}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {enCours.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                En cours
              </h2>
              <Groupe
                liste={enCours}
                surStatut={changerStatut}
                surModification={appliquerModification}
                surSuppression={supprimer}
              />
            </section>
          )}

          {/* `<details>` natif : le pliage, le clavier et l'état déplié annoncé
              aux lecteurs d'écran sont gratuits, et un groupe replié n'a besoin
              d'aucun état React. */}
          <details className="group flex flex-col gap-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted [&::-webkit-details-marker]:hidden">
              {/* Sans chevron, un titre replié ne se lit pas comme cliquable —
                  et le groupe entier passe pour une liste vide. */}
              <svg
                viewBox="0 0 12 12"
                className="h-3 w-3 transition-transform group-open:rotate-90"
                aria-hidden="true"
              >
                <path
                  d="M4 2l4 4-4 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Terminés ({termines.length})
            </summary>
            <div className="pt-3">
              <Groupe
                liste={termines}
                surStatut={changerStatut}
                surModification={appliquerModification}
                surSuppression={supprimer}
              />
            </div>
          </details>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-pois-rise fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md px-5 pb-6"
        >
          <div className="flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-lg">
            <span className="flex-1 text-sm">{toast.texte}</span>
            {toast.annuler && (
              <button
                type="button"
                onClick={toast.annuler}
                className="shrink-0 font-semibold underline underline-offset-4"
              >
                Annuler
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Groupe({
  liste,
  surStatut,
  surModification,
  surSuppression,
}: {
  liste: ChicheListe[];
  surStatut: (chiche: ChicheListe, status: ChicheStatus) => void;
  surModification: (chiche: ChicheListe, titre: string, config: ChicheConfig) => void;
  surSuppression: (chiche: ChicheListe) => void;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {liste.map((chiche) => (
        <Ligne
          key={chiche.slug}
          chiche={chiche}
          surStatut={(status) => surStatut(chiche, status)}
          surModification={(titre, config) => surModification(chiche, titre, config)}
          surSuppression={() => surSuppression(chiche)}
        />
      ))}
    </ul>
  );
}

function Ligne({
  chiche,
  surStatut,
  surModification,
  surSuppression,
}: {
  chiche: ChicheListe;
  surStatut: (status: ChicheStatus) => void;
  surModification: (titre: string, config: ChicheConfig) => void;
  surSuppression: () => void;
}) {
  return (
    <li className="flex items-center rounded-2xl bg-surface pr-1 transition hover:border-pois">
      <Link
        href={`/app/c/${chiche.slug}`}
        className="flex min-w-0 flex-1 items-center gap-4 px-4 py-4"
      >
        <span className="text-2xl" role="img" aria-hidden="true">
          {emojiDe(chiche.config)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={`truncate ${chiche.nonLus > 0 ? "font-bold" : "font-medium"}`}
          >
            {chiche.titre}
          </span>
          <span className="text-xs text-muted">
            {destinataireDe(chiche.config)
              ? `Pour ${destinataireDe(chiche.config)} · `
              : ""}
            {chiche.dateLabel}
            {/* Le « clos » reste sur la ligne : les sections ne se voient plus
                une fois le groupe replié, et un chiche partagé peut se relire
                hors de sa section. */}
            {chiche.status === "closed" && " · clos"}
          </span>
        </span>

        {/* Le nombre seul est ambigu — « 3 » sur quoi ? — et la pastille ne dit
            rien à l'oreille. Le visuel est donc masqué aux lecteurs d'écran,
            qui reçoivent la phrase entière. */}
        <span className="sr-only">{resume(chiche)}</span>
        <span aria-hidden="true" className="flex shrink-0 items-center gap-2">
          {chiche.nonLus > 0 && (
            <span className="h-2.5 w-2.5 rounded-full bg-pois-fort" />
          )}
          <span
            className={`text-sm font-semibold ${
              chiche.nonLus > 0 ? "text-pois-fort" : "text-muted"
            }`}
          >
            {chiche.releves}
          </span>
        </span>
      </Link>

      <MenuChiche
        slug={chiche.slug}
        titre={chiche.titre}
        type={chiche.type}
        config={chiche.config}
        url={chiche.url}
        status={chiche.status}
        nbReponses={chiche.reponses}
        surStatut={surStatut}
        surModification={surModification}
        surSuppression={surSuppression}
      />
    </li>
  );
}

function AucunChiche() {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-surface px-4 py-12 text-center">
      <PoisChiche className="h-16 w-16 text-chiche/45" />
      <p className="text-sm text-muted">Tu n&apos;as pas encore lancé de chiche.</p>
      {/* Dans le shell : `/app/lancer`, pas la landing, qui est hors scope. */}
      <Link
        href="/app/lancer"
        className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background"
      >
        Lance ton premier chiche
      </Link>
    </div>
  );
}
