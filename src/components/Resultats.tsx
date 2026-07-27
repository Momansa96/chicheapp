"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { getResultsByToken, type OwnerChiche } from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";

import { intituleResultats, ListeReponses, messageVide } from "./ListeReponses";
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
  const destinataire = chiche.config?.destinataire?.trim() || undefined;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-7 px-5 py-10">
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="text-4xl" role="img" aria-hidden="true">
          {emoji}
        </span>
        <h1 className="text-balance text-xl font-bold leading-snug">{chiche.title}</h1>
        <p className="text-sm text-muted">Ton chiche est lancé.</p>
      </header>

      <PartagerBouton
        url={url}
        texte={chiche.title}
        libelle={destinataire ? `Envoyer à ${destinataire}` : "Partager le chiche"}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {intituleResultats(chiche.responses, chiche.type, destinataire)}
        </h2>
        <ListeReponses
          responses={chiche.responses}
          vide={messageVide(chiche.type, destinataire)}
        />
      </section>

      {/* §8 étape 6 place l'offre d'installation juste après le partage, mais
          elle ne peut pas vivre sur cet écran : le manifest a pour scope
          `/app`, donc Chrome ne déclenche `beforeinstallprompt` que là-bas, et
          « Sur l'écran d'accueil » depuis ici épinglerait une URL contenant le
          owner_token. On amène donc l'utilisateur dans le shell, où l'offre
          l'attend. */}
      <Link
        href="/app"
        className="rounded-full border border-pois-fort px-6 py-3 text-center font-semibold text-pois-fort transition hover:bg-pois-fort hover:text-background"
      >
        Être prévenu quand quelqu&apos;un relève
      </Link>
    </main>
  );
}
