"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { nePasSAbonner } from "@/lib/plateforme";
import {
  cleApplicative,
  etatPushServeur,
  lireEtatPush,
  versBase64Url,
} from "@/lib/push";
import { createClient } from "@/lib/supabase/client";

/**
 * Enregistre l'abonnement de cet appareil pour la session courante.
 *
 * Passe par un RPC `security definer` et non par un `upsert` : `endpoint` est
 * unique, et quand l'identité anonyme a changé, la ligne existante appartient
 * à l'ancien utilisateur — invisible sous RLS, donc l'`upsert` échoue en
 * 42501. Voir la migration 0009.
 *
 * Réutilise l'abonnement du navigateur s'il existe déjà. `subscribe()` ne
 * réclame pas de geste utilisateur quand la permission est acquise : seul
 * `requestPermission()` l'exige.
 */
async function enregistrerAbonnement(cle: string) {
  const registration = await navigator.serviceWorker.ready;
  const abonnement =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: cleApplicative(cle),
    }));

  const cles = abonnement.toJSON().keys;
  const { error } = await createClient().rpc("enregistrer_abonnement_push", {
    p_endpoint: abonnement.endpoint,
    p_p256dh: cles?.p256dh ?? versBase64Url(abonnement.getKey("p256dh")),
    p_auth: cles?.auth ?? versBase64Url(abonnement.getKey("auth")),
  });
  if (error) throw error;
}

/**
 * Bouton d'activation des notifications.
 *
 * L'autorisation exige un geste utilisateur, et un prompt déclenché au
 * chargement est refusé d'office par le navigateur — d'où un bouton explicite,
 * jamais sur le premier écran (§9).
 *
 * Honnêteté assumée : le §11.2 a été tranché sans repli mail. Quand le push
 * est indisponible ou refusé, on ne promet rien et on rappelle que l'écran de
 * résultats reste le moyen de suivre son chiche.
 *
 * `Notification.permission` ne dit PAS si l'abonnement existe côté serveur.
 * Les deux divergent dès que l'identité anonyme change, que l'Edge Function a
 * purgé l'abonnement sur un 404/410, ou que l'écriture avait échoué. Se fier à
 * la permission seule affichait « Notifications activées » sur un compte qui
 * ne recevrait jamais rien — et sans jamais réafficher le bouton. D'où la
 * réconciliation au montage : c'est l'état serveur qui fait foi.
 */
export function ActiverNotifications() {
  const etat = useSyncExternalStore(nePasSAbonner, lireEtatPush, etatPushServeur);
  const [fait, setFait] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [desynchro, setDesynchro] = useState(false);

  const cle = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    if (etat !== "accorde" || !cle) return;

    let vivant = true;
    enregistrerAbonnement(cle)
      .then(() => {
        if (vivant) setDesynchro(false);
      })
      .catch((cause) => {
        console.error(cause);
        if (vivant) setDesynchro(true);
      });
    return () => {
      vivant = false;
    };
  }, [etat, cle]);

  // Rendu serveur, navigateur sans push, ou iOS pas encore installé : on se
  // tait. L'offre d'installation voisine s'occupe déjà de ce dernier cas.
  if (etat === "indisponible" || !cle) return null;

  if (etat === "refuse") {
    return (
      <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
        Les notifications sont bloquées pour ce site. Tu peux les réautoriser
        dans les réglages de ton navigateur — sinon, cet écran reste à jour tout
        seul.
      </p>
    );
  }

  async function reessayer() {
    setPending(true);
    setError(null);
    try {
      await enregistrerAbonnement(cle!);
      setDesynchro(false);
    } catch (cause) {
      console.error(cause);
      setError("Le rattachement a échoué. Réessaie dans un instant.");
    } finally {
      setPending(false);
    }
  }

  if (etat === "accorde" || fait) {
    // La permission est là mais le serveur n'a rien : le dire plutôt que de
    // promettre des notifications qui ne partiront pas.
    if (desynchro) {
      return (
        <div className="flex flex-col gap-2">
          <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
            Les notifications ne sont pas rattachées à cet appareil. Tant que
            ce n&apos;est pas fait, on ne pourra pas te prévenir.
          </p>
          <button
            type="button"
            onClick={reessayer}
            disabled={pending}
            className="rounded-full border border-pois-fort px-5 py-3 text-sm font-semibold text-pois-fort transition disabled:opacity-40"
          >
            {pending ? "Rattachement…" : "Rattacher cet appareil"}
          </button>
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
        </div>
      );
    }

    return (
      <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted">
        Notifications activées. On te prévient dès que quelqu&apos;un relève.
      </p>
    );
  }

  async function activer() {
    setPending(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPending(false);
        return;
      }

      await enregistrerAbonnement(cle!);
      setFait(true);
    } catch (cause) {
      console.error(cause);
      setError("L'activation a échoué. Réessaie dans un instant.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={activer}
        disabled={pending}
        className="rounded-full border border-pois-fort px-5 py-3 text-sm font-semibold text-pois-fort transition disabled:opacity-40"
      >
        {pending ? "Activation…" : "Me prévenir quand quelqu'un relève"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
