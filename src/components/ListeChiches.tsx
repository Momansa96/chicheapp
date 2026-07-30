"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { supprimerChiche, type ChicheStatus } from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";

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
  emoji: string;
  destinataire?: string;
  dateLabel: string;
  url: string;
  status: ChicheStatus;
  releves: number;
  reponses: number;
};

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

  const visibles = chiches.filter((c) => !masques.includes(c.slug));

  return (
    <>
      {visibles.length === 0 ? (
        <AucunChiche />
      ) : (
        <ul className="flex flex-col gap-3">
          {visibles.map((chiche) => (
            <li
              key={chiche.slug}
              className="flex items-center rounded-2xl bg-surface pr-1 transition hover:border-pois"
            >
              <Link
                href={`/app/c/${chiche.slug}`}
                className="flex min-w-0 flex-1 items-center gap-4 px-4 py-4"
              >
                <span className="text-2xl" role="img" aria-hidden="true">
                  {chiche.emoji}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{chiche.titre}</span>
                  <span className="text-xs text-muted">
                    {chiche.destinataire ? `Pour ${chiche.destinataire} · ` : ""}
                    {chiche.dateLabel}
                    {chiche.status === "closed" && " · clos"}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-pois-fort">
                  {chiche.releves}
                </span>
              </Link>

              <MenuChiche
                slug={chiche.slug}
                titre={chiche.titre}
                emoji={chiche.emoji}
                url={chiche.url}
                status={chiche.status}
                nbReponses={chiche.reponses}
                surStatut={(status) =>
                  setChiches((prev) =>
                    prev.map((c) => (c.slug === chiche.slug ? { ...c, status } : c)),
                  )
                }
                surSuppression={() =>
                  demandeConfirmation(chiche.reponses)
                    ? void supprimerMaintenant(chiche)
                    : supprimerAvecFilet(chiche)
                }
              />
            </li>
          ))}
        </ul>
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

function AucunChiche() {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-surface px-4 py-12 text-center">
      <PoisChiche className="h-16 w-16 text-chiche/45" />
      <p className="text-sm text-muted">Tu n&apos;as pas encore lancé de chiche.</p>
      <Link
        href="/"
        className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background"
      >
        Lance ton premier chiche
      </Link>
    </div>
  );
}
