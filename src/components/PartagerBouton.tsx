"use client";

import { useState } from "react";

/**
 * Partage natif (Web Share API) avec repli presse-papier.
 *
 * Le partage fait partie de la boucle, pas d'un lot séparé (§10) : c'est le
 * geste qui transforme un chiche créé en chiche vu.
 */
export function PartagerBouton({
  url,
  texte,
  libelle = "Partager le chiche",
  variante = "principal",
}: {
  url: string;
  texte: string;
  /** « Envoyer à Marie » sur un 1-to-1 : on nomme la personne, on ne diffuse pas. */
  libelle?: string;
  variante?: "principal" | "discret";
}) {
  const [copie, setCopie] = useState(false);

  async function partager() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Chiche", text: texte, url });
        return;
      } catch (cause) {
        // Feuille de partage fermée par l'utilisateur : ce n'est pas une erreur.
        if ((cause as Error)?.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopie(true);
      setTimeout(() => setCopie(false), 2500);
    } catch {
      // Presse-papier refusé : l'URL reste affichée juste en dessous.
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={partager}
        className={
          variante === "principal"
            ? "rounded-full bg-pois-fort px-6 py-4 text-lg font-semibold text-background transition active:scale-[0.98]"
            : "rounded-full border border-pois-fort px-5 py-2.5 text-sm font-semibold text-pois-fort transition active:scale-[0.98]"
        }
      >
        {libelle}
      </button>
      <p className="truncate rounded-xl bg-surface px-4 py-2 text-center text-xs text-muted">
        {copie ? "Lien copié ✓" : url}
      </p>
    </div>
  );
}
