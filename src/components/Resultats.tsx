"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { getResultsByToken, type OwnerChiche } from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";

import { compteurRelevés, ListeReponses } from "./ListeReponses";
import { PartagerBouton } from "./PartagerBouton";

const POLL_MS = 5000;

/**
 * Écran de résultats ouvert par `owner_token`, sans session.
 *
 * Polling et non Realtime : cet écran est justement celui qu'on atteint quand
 * on n'a pas de session (frontière Safari <-> PWA iOS, §6), donc sans les
 * policies RLS que `postgres_changes` exige. Le dashboard authentifié
 * (`/app/c/[slug]`), lui, s'abonne pour de vrai.
 */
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

  const refresh = useCallback(async () => {
    try {
      const fresh = await getResultsByToken(supabase, slug, token);
      if (fresh) setChiche(fresh);
    } catch {
      // Confort : une passe ratée n'a pas à alerter.
    }
  }, [supabase, slug, token]);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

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

      <PartagerBouton url={url} texte={chiche.title} />

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {compteurRelevés(chiche.responses)}
        </h2>
        <ListeReponses responses={chiche.responses} />
      </section>

      <Link
        href="/app"
        className="text-center text-sm text-muted underline-offset-4 hover:underline"
      >
        Retrouver tous mes chiches
      </Link>

      {/* Étape 3 : c'est ici, après le partage, que se propose l'installation
          de la PWA puis les notifications — jamais avant (§8, étape 6). */}
    </main>
  );
}
