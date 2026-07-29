"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import {
  clearAnswered,
  readAnswered,
  readAnsweredOnServer,
  readNom,
  subscribeAnswered,
  writeAnswered,
} from "@/lib/answered";
import {
  ANSWER_LATER,
  ANSWER_YES,
  getChicheBySlug,
  RefusReponse,
  submitResponse,
  type PublicChiche,
} from "@/lib/chiche";
import { listeDeNoms } from "@/lib/format";
import { publicClient } from "@/lib/supabase/public";
import { descripteur, destinataireDe, emojiDe } from "@/lib/types-chiche";

import { PoisChiche } from "./PoisChiche";

/**
 * `anon` n'a aucune policy RLS, donc aucun abonnement Realtime possible (§7).
 * Le compteur vit par refetch après soumission + ce polling léger.
 */
const POLL_MS = 5000;

/** Doit rester aligné sur la contrainte de `submit_response` (§7). */
const MAX_NAME = 40;

/**
 * On ne dit jamais « tu as été limité » : le répondant qui tombe sur ce cas est
 * bien plus souvent derrière le NAT d'un opérateur mobile qu'en train de
 * tricher (§11.3). Le message reste neutre et invite à revenir.
 */
function messageRefus(cause: unknown): string {
  if (!(cause instanceof RefusReponse)) {
    return "Ça n'est pas passé. Réessaie dans un instant.";
  }

  switch (cause.motif) {
    case "rate_limited":
      return "Trop de réponses depuis ce réseau pour le moment. Réessaie dans quelques minutes.";
    case "challenge_not_found":
      return "Ce chiche vient d'être clos.";
    case "invalid_name":
      return "Ton prénom fait au plus 40 caractères.";
    default:
      return "Ça n'est pas passé. Réessaie dans un instant.";
  }
}

export function Repondre({
  slug,
  initial,
}: {
  slug: string;
  initial: PublicChiche;
}) {
  const supabase = useMemo(() => publicClient(), []);
  const [chiche, setChiche] = useState(initial);
  const answered = useSyncExternalStore(
    subscribeAnswered,
    () => readAnswered(slug),
    readAnsweredOnServer,
  );
  const [justAnswered, setJustAnswered] = useState(false);

  const type = descripteur(chiche.type);
  const destinataire = destinataireDe(chiche.config);

  // Sur un chiche nominatif, on sait déjà à qui on parle : le champ est
  // prérempli et la réponse tient littéralement en un tap (§3).
  const [name, setName] = useState(type.nominatif ? (destinataire ?? "") : "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const fresh = await getChicheBySlug(supabase, slug);
      if (fresh) setChiche(fresh);
    } catch {
      // Le polling est du confort : une passe ratée n'a pas à alerter.
    }
  }, [supabase, slug]);

  useEffect(() => {
    if (!type.polling) return;

    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [refresh, type.polling]);

  /** `nomForce` sert au changement d'avis, où le champ n'est plus à l'écran. */
  async function repondre(answer: string, nomForce?: string) {
    const trimmed = (nomForce ?? name).trim();
    if (!trimmed) {
      // Vu aussi par quelqu'un qui décline : ne pas parler de relever.
      setError("Ton prénom, juste pour qu'on sache qui répond.");
      return;
    }

    setPending(true);
    setError(null);
    try {
      await submitResponse(supabase, slug, trimmed, answer);
      writeAnswered(slug, answer, trimmed);
      setJustAnswered(true);
      await refresh();
    } catch (cause) {
      console.error(cause);
      setError(messageRefus(cause));
    } finally {
      setPending(false);
    }
  }

  /**
   * « Une autre fois » annonce un plus tard — l'écran doit donc pouvoir y
   * revenir, sinon le mot ment. Le prénom a été mémorisé au moment du refus,
   * donc ça tient en un tap même après rechargement ; s'il manque (stockage
   * bloqué, navigation privée), on rend simplement la main au formulaire.
   */
  async function changerAvis() {
    const connu = name.trim() || readNom(slug)?.trim();
    if (connu) {
      await repondre(ANSWER_YES, connu);
      return;
    }
    clearAnswered(slug);
  }

  const chauds = chiche.responses.filter((r) => r.answer === ANSWER_YES);
  const emoji = emojiDe(chiche.config);
  const clos = chiche.status === "closed";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-5 py-10">
      <header className="flex flex-col items-center gap-4 text-center">
        <span className="text-5xl" role="img" aria-hidden="true">
          {emoji}
        </span>
        {type.nominatif && destinataire && (
          <p className="animate-pois-rise text-sm font-medium text-pois-fort">
            Salut {destinataire}, c&apos;est pour toi.
          </p>
        )}
        <h1 className="text-balance text-2xl font-bold leading-snug">
          {chiche.title}
        </h1>
      </header>

      {type.preuveSociale && chauds.length > 0 && (
        <p className="rounded-2xl bg-surface px-4 py-3 text-center text-sm text-muted">
          <strong className="font-semibold text-foreground">
            {listeDeNoms(chauds.map((r) => r.name))}
          </strong>{" "}
          {chauds.length > 1 ? "sont chauds" : "est chaud"}
        </p>
      )}

      {clos ? (
        <p className="text-center text-muted">Ce chiche est clos.</p>
      ) : answered ? (
        <Confirmation
          answer={answered}
          anime={justAnswered}
          pending={pending}
          erreur={error}
          onChangerAvis={changerAvis}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <label htmlFor="name" className="sr-only">
            Ton prénom
          </label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, MAX_NAME))}
            placeholder="Ton prénom"
            autoComplete="given-name"
            enterKeyHint="done"
            className="w-full rounded-2xl border border-border bg-surface px-4 py-4 text-center text-lg outline-none placeholder:text-muted focus:border-pois-fort"
          />

          {error && (
            <p role="alert" className="text-center text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={pending}
            onClick={() => repondre(ANSWER_YES)}
            className="rounded-full bg-pois-fort px-6 py-5 text-xl font-bold text-background transition active:scale-[0.98] disabled:opacity-40"
          >
            Chiche&nbsp;!
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => repondre(ANSWER_LATER)}
            className="rounded-full px-6 py-3 text-muted underline-offset-4 transition hover:underline disabled:opacity-40"
          >
            Une autre fois
          </button>
        </div>
      )}
    </main>
  );
}

/**
 * Écran de confirmation. Porte le CTA « Lance ton propre chiche » : c'est la
 * boucle de croissance du produit (§8), peu coûteuse parce que la création ne
 * demande pas de compte.
 */
function Confirmation({
  answer,
  anime,
  pending,
  erreur,
  onChangerAvis,
}: {
  answer: string;
  anime: boolean;
  pending: boolean;
  erreur: string | null;
  onChangerAvis: () => void;
}) {
  const accepte = answer === ANSWER_YES;

  return (
    // La confirmation remplace le formulaire sans changer de page : sans
    // annonce vocale, un lecteur d'écran ne signale rien du tout.
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center gap-5 text-center"
    >
      {/* Le clin d'œil est la récompense : on ne le fait pas à quelqu'un qui
          vient de décliner. Un refus reçoit la mine déçue, en sourdine — mais
          bien la mascotte, pas une silhouette éteinte : c'est encore le produit
          qui parle, et il reste aimable. */}
      <PoisChiche
        humeur={accepte ? "clin" : "triste"}
        className={`h-20 w-20 ${accepte ? "text-chiche" : "text-chiche/60"} ${
          anime ? "animate-pois-pop" : ""
        }`}
      />
      <p className={`text-xl font-semibold ${anime ? "animate-pois-rise" : ""}`}>
        {accepte ? "Chiche ! C'est noté." : "Une autre fois, alors."}
      </p>
      <p className="text-sm text-muted">
        {accepte
          ? "On prévient celui qui a lancé le chiche."
          : "Pas de souci — la porte reste ouverte."}
      </p>

      {/* La porte, concrètement. Sans ce bouton la phrase au-dessus est fausse :
          le drapeau localStorage remplaçait le formulaire définitivement, et
          « une autre fois » valait « jamais ». Un accord, lui, ne se reprend
          pas — c'est un engagement, pas un report. */}
      {!accepte && (
        <>
          {erreur && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {erreur}
            </p>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={onChangerAvis}
            className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background transition active:scale-[0.98] disabled:opacity-40"
          >
            {pending ? "On note…" : "Finalement, chiche !"}
          </button>
        </>
      )}

      <Link
        href="/"
        className="mt-4 rounded-full border border-pois-fort px-6 py-3 font-semibold text-pois-fort transition hover:bg-pois-fort hover:text-background"
      >
        Lance ton propre chiche
      </Link>
    </div>
  );
}
