"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ANSWER_YES,
  getResultsByToken,
  type OwnerChiche,
} from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";

import { PoisChiche } from "./PoisChiche";

const POLL_MS = 5000;

export function Resultats({
  initial,
  slug,
  token,
  url,
}: {
  initial: OwnerChiche;
  slug: string;
  token: string;
  url: string;
}) {
  const supabase = useMemo(() => publicClient(), []);
  const [chiche, setChiche] = useState(initial);
  const [copie, setCopie] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const fresh = await getResultsByToken(supabase, slug, token);
      if (fresh) setChiche(fresh);
    } catch {
      // Confort : une passe ratée n'a pas à alerter.
    }
  }, [supabase, slug, token]);

  // Étape 2 remplacera ce polling par Realtime : l'initiateur, lui, est
  // authentifié et dispose donc des policies nécessaires à l'abonnement (§7).
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  async function partager() {
    const partage = {
      title: "Chiche",
      text: chiche.title,
      url,
    };

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(partage);
        return;
      } catch (cause) {
        // L'utilisateur a fermé la feuille de partage : ce n'est pas une erreur.
        if ((cause as Error)?.name === "AbortError") return;
      }
    }

    await navigator.clipboard.writeText(url);
    setCopie(true);
    setTimeout(() => setCopie(false), 2500);
  }

  const chauds = chiche.responses.filter((r) => r.answer === ANSWER_YES);
  const plusTard = chiche.responses.filter((r) => r.answer !== ANSWER_YES);
  const emoji = typeof chiche.config?.emoji === "string" ? chiche.config.emoji : "🫘";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-7 px-5 py-10">
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="text-4xl" role="img" aria-hidden="true">
          {emoji}
        </span>
        <h1 className="text-balance text-xl font-bold leading-snug">{chiche.title}</h1>
        <p className="text-sm text-muted">Ton chiche est lancé.</p>
      </header>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={partager}
          className="rounded-full bg-pois-fort px-6 py-4 text-lg font-semibold text-background transition active:scale-[0.98]"
        >
          Partager le chiche
        </button>
        <p className="truncate rounded-xl bg-surface px-4 py-2 text-center text-xs text-muted">
          {copie ? "Lien copié ✓" : url}
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {chauds.length === 0
            ? "Personne n'a encore relevé"
            : chauds.length === 1
              ? "1 personne a relevé"
              : `${chauds.length} personnes ont relevé`}
        </h2>

        {chiche.responses.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface px-4 py-10 text-center">
            <PoisChiche className="h-12 w-12 text-border" />
            <p className="text-sm text-muted">
              Partage le lien — les réponses arrivent ici en direct.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {chauds.map((r, i) => (
              <li
                key={`${r.name}-${r.created_at}-${i}`}
                className="animate-pois-rise flex items-center justify-between rounded-2xl bg-surface px-4 py-3"
              >
                <span className="font-medium">{r.name}</span>
                <span className="text-sm font-semibold text-pois-fort">Chiche !</span>
              </li>
            ))}
            {plusTard.map((r, i) => (
              <li
                key={`${r.name}-${r.created_at}-${i}`}
                className="flex items-center justify-between rounded-2xl px-4 py-3 opacity-60"
              >
                <span>{r.name}</span>
                <span className="text-sm text-muted">Une autre fois</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Étape 3 : c'est ici, après le partage, que se propose l'installation
          de la PWA puis les notifications — jamais avant (§8, étape 6). */}
    </main>
  );
}
