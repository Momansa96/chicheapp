"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { getResultsByToken, type OwnerChiche } from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";
import { descripteur, destinataireDe, emojiDe } from "@/lib/types-chiche";

import { ListeReponses } from "./ListeReponses";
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

  /**
   * Préchauffe la page publique et son image OG.
   *
   * WhatsApp fabrique l'aperçu pendant que l'utilisateur tape son message, et
   * l'abandonne s'il appuie sur envoyer avant qu'il soit prêt. Or c'est
   * exactement l'enchaînement du §8 : on arrive ici, on partage dans la foulée.
   * Ces deux requêtes lancent la génération pendant qu'il lit l'écran, de sorte
   * que le crawler trouve tout déjà chaud.
   */
  useEffect(() => {
    void fetch(url).catch(() => {});
    void fetch(`${url}/opengraph-image`).catch(() => {});
  }, [url]);

  const type = descripteur(chiche.type);
  const emoji = emojiDe(chiche.config);
  const destinataire = destinataireDe(chiche.config);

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
        libelle={type.libellePartage(destinataire)}
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {type.intituleResultats(chiche.responses, destinataire)}
        </h2>
        <ListeReponses
          responses={chiche.responses}
          vide={type.messageVide(destinataire)}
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
        {/* « une fois pour tous tes chiches » n'est pas un détail de style :
            l'abonnement push vaut pour l'appareil, jamais pour un chiche. Cet
            écran suit chaque création, et sans cette précision il donne à
            croire qu'il faut réactiver les alertes à chaque fois. Il ne peut
            pas afficher l'état réel — il est hors session, donc aveugle à
            `push_subscriptions`. */}
        Être prévenu — une fois pour tous tes chiches
      </Link>
    </main>
  );
}
