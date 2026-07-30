"use client";

import { useMemo, useRef, useState } from "react";

import {
  definirStatut,
  EMOJIS,
  MAX_DESTINATAIRE,
  MAX_TITLE,
  modifierChiche,
  type ChicheConfig,
  type ChicheStatus,
  type ChicheType,
} from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";
import { descripteur, destinataireDe, emojiDe } from "@/lib/types-chiche";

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
  type: ChicheType;
  config: ChicheConfig;
  /** Calculée côté serveur : `chicheUrl()` lit des variables absentes du bundle. */
  url: string;
  status: ChicheStatus;
  nbReponses: number;
  /** Remonte le nouveau statut pour que la ligne se mette à jour sans recharger. */
  surStatut?: (status: ChicheStatus) => void;
  /** Idem après une correction du titre ou de l'emoji. */
  surModification?: (titre: string, config: ChicheConfig) => void;
  /** L'utilisateur a tranché : au parent d'exécuter, avec ou sans filet. */
  surSuppression: () => void;
};

/**
 * Menu d'actions d'un chiche : partager, modifier, clore, supprimer.
 *
 * Le geste est un bouton « ⋯ » et non un balayage. Le balayage est invisible
 * tant qu'on ne le connaît pas, et sur une liste qui défile il produit des
 * faux positifs — deux défauts qu'un utilisateur ne signale jamais, il cesse
 * simplement d'utiliser la fonction.
 *
 * Une seule `<dialog>` pour les trois vues : `showModal()` donne le piège au
 * clavier et la fermeture par Échap sans code, mais empiler deux dialogues
 * modaux reste hasardeux selon les navigateurs.
 */
export function MenuChiche({
  slug,
  titre,
  type,
  config,
  url,
  status,
  nbReponses,
  surStatut,
  surModification,
  surSuppression,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const dialogue = useRef<HTMLDialogElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  const [vue, setVue] = useState<"actions" | "confirmation" | "edition">("actions");
  const [pending, setPending] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Brouillon de la vue d'édition, remis à la valeur en base à chaque
  // ouverture : un formulaire qui garde une saisie abandonnée la ferait
  // réapparaître au prochain « Modifier », sans qu'on comprenne d'où elle sort.
  const [titreEdit, setTitreEdit] = useState(titre);
  const [emojiEdit, setEmojiEdit] = useState(() => emojiDe(config));
  const [destinataireEdit, setDestinataireEdit] = useState(
    () => destinataireDe(config) ?? "",
  );

  const clos = status === "closed";
  const emoji = emojiDe(config);
  /** Un chiche adressé à quelqu'un : son prénom fait partie de ce qu'on corrige. */
  const nominatif = descripteur(type).nominatif;

  function ouvrir() {
    setVue("actions");
    setErreur(null);
    setTitreEdit(titre);
    setEmojiEdit(emoji);
    setDestinataireEdit(destinataireDe(config) ?? "");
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

  async function enregistrer() {
    const titreNet = titreEdit.trim();
    if (!titreNet) {
      setErreur("Un chiche sans question, ça ne se relève pas.");
      return;
    }

    const quiNet = destinataireEdit.trim();
    if (nominatif && !quiNet) {
      setErreur("Sans prénom, on ne sait plus à qui ce chiche s'adresse.");
      return;
    }

    // La config est réécrite en entier, jamais fusionnée en base : toute clé
    // absente d'ici serait perdue.
    const configCible: ChicheConfig = {
      ...config,
      emoji: emojiEdit,
      ...(nominatif ? { destinataire: quiNet } : {}),
    };

    setPending(true);
    setErreur(null);
    try {
      await modifierChiche(supabase, slug, { title: titreNet, config: configCible });
      surModification?.(titreNet, configCible);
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
        /**
         * Fermeture au tap sur le fond.
         *
         * Le test porte sur le panneau, pas sur l'élément `dialog` : celui-ci
         * occupe tout l'écran, mais la `div` de centrage aussi, et c'est elle
         * que le tap atteint. Comparer la cible au `dialog` ne se vérifiait
         * donc jamais, et la feuille n'avait aucune sortie au doigt.
         */
        onClick={(e) => {
          if (!panneau.current?.contains(e.target as Node)) fermer();
        }}
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 text-foreground backdrop:bg-black/50"
      >
        <div className="flex h-full items-end justify-center sm:items-center">
          {/* `max-h-full` + défilement : la vue d'édition est bien plus haute
              que le menu, et sur un petit écran clavier ouvert le panneau
              dépasserait sans qu'on puisse atteindre « Enregistrer ». */}
          <div
            ref={panneau}
            className="animate-pois-rise max-h-full w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface p-5 pb-8 sm:rounded-3xl sm:pb-5"
          >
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

                <Action titre="Modifier" onClick={() => setVue("edition")}>
                  {nominatif
                    ? "Corriger le prénom, la question ou l'emoji."
                    : "Corriger la question ou changer l'emoji."}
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

                {/* Une sortie visible, en plus du tap sur le fond. Sur mobile
                    il n'y a pas de touche Échap, et un fond cliquable ne
                    s'apprend pas — sans ce bouton, la seule façon de refermer
                    la feuille est de choisir une action. */}
                <button
                  type="button"
                  onClick={fermer}
                  className="mt-3 rounded-full border border-border px-6 py-3 text-sm font-semibold text-muted transition active:scale-[0.98]"
                >
                  Fermer
                </button>
              </div>
            ) : vue === "edition" ? (
              <div className="flex flex-col gap-4">
                {/* Le prénom d'abord : c'est lui qu'on lit en haut de la page
                    du répondant, dans l'aperçu WhatsApp, et c'est sous lui que
                    sa réponse s'enregistre — le champ est prérempli chez lui.
                    Une coquille ici coûte plus cher que dans le titre. */}
                {nominatif && (
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor={`destinataire-${slug}`}
                      className="text-sm font-medium"
                    >
                      Son prénom
                    </label>
                    <input
                      id={`destinataire-${slug}`}
                      value={destinataireEdit}
                      onChange={(e) =>
                        setDestinataireEdit(e.target.value.slice(0, MAX_DESTINATAIRE))
                      }
                      placeholder="Marie"
                      autoComplete="off"
                      className="w-full rounded-2xl border border-border bg-background px-4 py-3 outline-none placeholder:text-muted focus:border-pois-fort"
                    />
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <label htmlFor={`titre-${slug}`} className="text-sm font-medium">
                    Ton chiche
                  </label>
                  <textarea
                    id={`titre-${slug}`}
                    value={titreEdit}
                    onChange={(e) => setTitreEdit(e.target.value.slice(0, MAX_TITLE))}
                    rows={3}
                    autoFocus
                    className="w-full resize-none rounded-2xl border border-border bg-background p-4 outline-none focus:border-pois-fort"
                  />
                  <span className="self-end text-xs text-muted">
                    {titreEdit.length}/{MAX_TITLE}
                  </span>
                </div>

                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-medium">Une touche perso</legend>
                  <div className="flex flex-wrap gap-2">
                    {EMOJIS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setEmojiEdit(option)}
                        aria-pressed={emojiEdit === option}
                        className={`h-11 w-11 rounded-full text-xl transition ${
                          emojiEdit === option
                            ? "bg-pois ring-2 ring-pois-fort"
                            : "border border-border bg-background hover:border-pois"
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {/* Dit avant l'enregistrement ce que la correction ne rattrape
                    pas : les crawlers d'aperçu mettent en cache par URL, et le
                    message déjà envoyé garde son ancien titre. */}
                <p className="text-xs text-muted">
                  Le lien déjà partagé garde l&apos;aperçu envoyé — la correction
                  vaut pour la page et pour les prochains partages.
                </p>

                <button
                  type="button"
                  onClick={enregistrer}
                  disabled={
                    pending ||
                    !titreEdit.trim() ||
                    (nominatif && !destinataireEdit.trim())
                  }
                  className="rounded-full bg-pois-fort px-6 py-3.5 font-semibold text-background transition active:scale-[0.98] disabled:opacity-40"
                >
                  {pending ? "On enregistre…" : "Enregistrer"}
                </button>
                <button
                  type="button"
                  onClick={() => setVue("actions")}
                  className="rounded-full px-6 py-2 text-sm text-muted"
                >
                  Annuler
                </button>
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
