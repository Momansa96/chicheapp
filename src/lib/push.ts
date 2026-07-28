/**
 * Capacités Web Push, côté navigateur (§9).
 *
 * Rappel utile : le push ne demande PAS d'installation sur desktop ni sur
 * Android en navigateur. C'est iOS/iPadOS qui l'exige — Safari ne l'autorise
 * que pour une web app ajoutée à l'écran d'accueil, depuis iOS 16.4.
 */
import { lireEstInstallee, lirePlateforme } from "./plateforme";

export type EtatPush =
  /** Le navigateur ne sait pas faire (ou iOS sans installation). */
  | "indisponible"
  /** Installable et pas encore demandé. */
  | "proposable"
  /** Déjà accordé. */
  | "accorde"
  /** Refusé : on ne redemandera pas, le navigateur ne rouvrira pas la boîte. */
  | "refuse";

function supporte(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function lireEtatPush(): EtatPush {
  if (!supporte()) return "indisponible";

  // Sur iOS, la souscription échoue tant que l'app n'est pas sur l'écran
  // d'accueil. Proposer le bouton là-bas ne ferait que produire une erreur.
  if (lirePlateforme() === "ios" && !lireEstInstallee()) return "indisponible";

  const permission = Notification.permission;
  if (permission === "granted") return "accorde";
  if (permission === "denied") return "refuse";
  return "proposable";
}

export const etatPushServeur = (): EtatPush => "indisponible";

/**
 * La clé publique VAPID voyage en base64url ; l'API la veut en octets.
 *
 * Le tampon est alloué explicitement : `Uint8Array.from` produit un
 * `Uint8Array<ArrayBufferLike>`, que `applicationServerKey` refuse — il exige
 * un `BufferSource` adossé à un vrai `ArrayBuffer`.
 */
export function cleApplicative(base64url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const brut = atob(base64);

  const tampon = new ArrayBuffer(brut.length);
  const octets = new Uint8Array(tampon);
  for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
  return octets;
}

/** Encode en base64url une clé binaire renvoyée par `PushSubscription`. */
export function versBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const octets = new Uint8Array(buffer);
  let binaire = "";
  for (const octet of octets) binaire += String.fromCharCode(octet);
  return btoa(binaire).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
