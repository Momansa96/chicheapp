"use client";

import { useMemo, useRef, useState } from "react";

import { definirStatut, type ChicheStatus } from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";

/**
 * Un chiche qui a déjà des réponses mérite une confirmation explicite ; un
 * chiche vide n'en mérite pas — il reçoit une annulation, qui coûte moins cher.
 *
 * La règle est ici, en un seul endroit, parce que deux composants en dépendent
 * et qu'ils doivent rester d'accord : `MenuChiche` décide d'afficher la
 * confirmation, `ListeChiches` décide de différer la suppression. Si les deux
 * divergent, on obtient soit une confirmation suivie d'une annulation (bruit),
 * soit une suppression immédiate sans filet (perte).
 */
export function demandeConfirmation(nbReponses: number): boolean {
  return nbReponses > 0;
}

type Props = {
  slug: string;
  titre: string;
  emoji: string;
  /** Calculée côté serveur : `chicheUrl()` lit des variables absentes du bundle. */
  url: string;
  status: ChicheStatus;
  nbReponses: number;
  /** Remonte le nouveau statut pour que la ligne se mette à jour sans recharger. */
  surStatut?: (status: ChicheStatus) => void;
  /** L'utilisateur a tranché : au parent d'exécuter, avec ou sans filet. */
  surSuppression: () => void;
};

/**
 * Menu d'actions d'un chiche : partager, clore, supprimer.
 *
 * Le geste est un bouton « ⋯ » et non un balayage. Le balayage est invisible
 * tant qu'on ne le connaît pas, et sur une liste qui défile il produit des
 * faux positifs — deux défauts qu'un utilisateur ne signale jamais, il cesse
 * simplement d'utiliser la fonction.
 *
 * Une seule `<dialog>` pour les deux vues : `showModal()` donne le piège au
 * clavier et la fermeture par Échap sans code, mais empiler deux dialogues
 * modaux reste hasardeux selon les navigateurs.
 */
export function MenuChiche({
  slug,
  titre,
  emoji,
  url,
  status,
  nbReponses,
  surStatut,
  surSuppression,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const dialogue = useRef<HTMLDialogElement>(null);
  const [vue, setVue] = useState<"actions" | "confirmation">("actions");
  const [pending, setPending] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const clos = status === "closed";

  function ouvrir() {
    setVue("actions");
    setErreur(null);
    dialogue.current?.showModal();
  }

  function fermer() {
    dialogue.current?.close();
  }

  async function partager() {
    fermer();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Chiche", text: titre, url });
        return;
      } catch (cause) {
        // Feuille de partage fermée : ce n'est pas une erreur.
        if ((cause as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Presse-papier refusé : rien à annoncer, le détail porte le lien.
    }
  }

  async function basculerStatut() {
    const cible: ChicheStatus = clos ? "open" : "closed";
    setPending(true);
    setErreur(null);
    try {
      await definirStatut(supabase, slug, cible);
      surStatut?.(cible);
      fermer();
    } catch (cause) {
      console.error(cause);
      setErreur("Ça n'est pas passé. Réessaie dans un instant.");
    } finally {
      setPending(false);
    }
  }

  function supprimer() {
    if (vue === "actions" && demandeConfirmation(nbReponses)) {
      setVue("confirmation");
      return;
    }
    fermer();
    surSuppression();
  }

  return (
    <>
      <button
        type="button"
        onClick={ouvrir}
        aria-label={`Actions pour « ${titre} »`}
        className="shrink-0 rounded-full px-3 py-4 text-muted transition hover:text-foreground active:scale-90"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
          <circle cx="10" cy="4" r="1.6" fill="currentColor" />
          <circle cx="10" cy="10" r="1.6" fill="currentColor" />
          <circle cx="10" cy="16" r="1.6" fill="currentColor" />
        </svg>
      </button>

      <dialog
        ref={dialogue}
        onClose={() => {
          setVue("actions");
          setErreur(null);
        }}
        // Le clic hors du panneau vise l'élément `dialog` lui-même : c'est le
        // seul moyen d'obtenir une fermeture au tap sur le fond.
        onClick={(e) => {
          if (e.target === dialogue.current) fermer();
        }}
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 text-foreground backdrop:bg-black/50"
      >
        <div className="flex h-full items-end justify-center sm:items-center">
          <div className="animate-pois-rise w-full max-w-md rounded-t-3xl bg-surface p-5 pb-8 sm:rounded-3xl sm:pb-5">
            <header className="mb-4 flex items-center gap-3 border-b border-border/40 pb-4">
              <span className="text-2xl" role="img" aria-hidden="true">
                {emoji}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{titre}</span>
            </header>

            {erreur && (
              <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-400">
                {erreur}
              </p>
            )}

            {vue === "actions" ? (
              <div className="flex flex-col">
                <Action titre="Partager le chiche" onClick={partager}>
                  Renvoyer le lien à ceux qui n&apos;ont pas répondu.
                </Action>

                <Action
                  titre={clos ? "Rouvrir le chiche" : "Clore le chiche"}
                  onClick={basculerStatut}
                  disabled={pending}
                >
                  {clos
                    ? "On pourra de nouveau le relever."
                    : "Le lien reste ouvert, mais plus personne ne peut le relever."}
                </Action>

                <Action titre="Supprimer" onClick={supprimer} danger>
                  Le lien déjà partagé ne fonctionnera plus.
                </Action>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <p className="text-sm">
                  <strong className="font-semibold">
                    {nbReponses === 1
                      ? "1 personne a répondu"
                      : `${nbReponses} personnes ont répondu`}
                    .
                  </strong>{" "}
                  <span className="text-muted">
                    Leurs réponses seront effacées avec le chiche, et le lien
                    partagé ne fonctionnera plus. C&apos;est définitif.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={supprimer}
                  className="rounded-full bg-red-700 px-6 py-3.5 font-semibold text-white transition active:scale-[0.98]"
                >
                  Supprimer définitivement
                </button>
                <button
                  type="button"
                  onClick={() => setVue("actions")}
                  className="rounded-full px-6 py-2 text-sm text-muted"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Ligne du menu : un libellé, et la phrase qui dit ce que le geste fait vraiment. */
function Action({
  titre,
  children,
  onClick,
  disabled,
  danger,
}: {
  titre: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col gap-0.5 rounded-2xl px-3 py-3.5 text-left transition active:bg-background disabled:opacity-40"
    >
      <span
        className={`font-semibold ${danger ? "text-red-700 dark:text-red-400" : ""}`}
      >
        {titre}
      </span>
      <span className="text-xs text-muted">{children}</span>
    </button>
  );
}
