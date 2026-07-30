"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  createChiche,
  EMOJIS,
  MAX_DESTINATAIRE,
  MAX_TITLE,
  type ChicheType,
} from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";
import { descripteur, ORDRE_TYPES } from "@/lib/types-chiche";

/**
 * Où atterrir après la création.
 *
 * `publique` mène à `/r/[slug]?t=…`, le seul écran de résultats qui fonctionne
 * sans session — c'est ce qu'il faut à un visiteur de la landing, dont la
 * session anonyme vit dans un navigateur qu'il peut refermer.
 *
 * `app` mène à `/app/c/[slug]`, qui montre la même chose mais reste dans le
 * `scope` du manifest. Depuis l'app installée, `/r/` ferait sortir vers le
 * navigateur juste après la création — barre d'URL comprise.
 */
type Destination = "publique" | "app";

export function LancerForm({
  destination = "publique",
}: {
  destination?: Destination;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ChicheType>("group");
  const [destinataire, setDestinataire] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const desc = descripteur(type);
  const complet = title.trim() && (!desc.nominatif || destinataire.trim());

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!complet || pending) return;

    setPending(true);
    setError(null);
    try {
      // La session anonyme est créée ici, silencieusement : aucun compte n'est
      // demandé avant d'avoir livré la valeur (§8).
      const { slug, ownerToken } = await createChiche(createClient(), {
        title,
        type,
        config: {
          emoji,
          ...(desc.nominatif ? { destinataire: destinataire.trim() } : {}),
        },
      });
      router.push(
        destination === "app" ? `/app/c/${slug}` : `/r/${slug}?t=${ownerToken}`,
      );
    } catch (cause) {
      console.error(cause);
      setError("Le chiche n'a pas pu être lancé. Réessaie dans un instant.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Tu le lances à qui&nbsp;?</legend>
        <div className="flex gap-2">
          {ORDRE_TYPES.map((candidat) => (
            <BoutonType
              key={candidat}
              actif={type === candidat}
              onClick={() => setType(candidat)}
              libelle={descripteur(candidat).libelle}
            />
          ))}
        </div>
      </fieldset>

      {desc.nominatif && (
        <div className="animate-pois-rise flex flex-col gap-2">
          <label htmlFor="destinataire" className="text-sm font-medium">
            Son prénom
          </label>
          <input
            id="destinataire"
            value={destinataire}
            onChange={(e) =>
              setDestinataire(e.target.value.slice(0, MAX_DESTINATAIRE))
            }
            placeholder="Marie"
            autoComplete="off"
            className="w-full rounded-2xl border border-border bg-surface px-4 py-4 text-lg outline-none placeholder:text-muted focus:border-pois-fort"
          />
          <p className="text-xs text-muted">
            On l&apos;accueille par son prénom, et elle répond en un seul tap.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="title" className="text-sm font-medium">
          Ton chiche
        </label>
        <textarea
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, MAX_TITLE))}
          rows={3}
          autoFocus
          placeholder={desc.exemple}
          className="w-full resize-none rounded-2xl border border-border bg-surface p-4 text-lg outline-none placeholder:text-muted focus:border-pois-fort"
        />
        <span className="self-end text-xs text-muted">
          {title.length}/{MAX_TITLE}
        </span>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Une touche perso</legend>
        <div className="flex flex-wrap gap-2">
          {EMOJIS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setEmoji(option)}
              aria-pressed={emoji === option}
              className={`h-11 w-11 rounded-full text-xl transition ${
                emoji === option
                  ? "bg-pois ring-2 ring-pois-fort"
                  : "bg-surface border border-border hover:border-pois"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!complet || pending}
        className="rounded-full bg-pois-fort px-6 py-4 text-lg font-semibold text-background transition disabled:opacity-40"
      >
        {pending ? "On lance…" : "Lance un chiche"}
      </button>
      <p className="text-center text-xs text-muted">
        Sans compte, sans installation. Tes amis répondent en un tap.
      </p>
    </form>
  );
}

function BoutonType({
  actif,
  onClick,
  libelle,
}: {
  actif: boolean;
  onClick: () => void;
  libelle: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={`flex-1 rounded-full px-4 py-3 text-sm font-semibold transition ${
        actif
          ? "bg-pois text-sur-pois ring-2 ring-pois-fort"
          : "border border-border bg-surface text-muted hover:border-pois"
      }`}
    >
      {libelle}
    </button>
  );
}
