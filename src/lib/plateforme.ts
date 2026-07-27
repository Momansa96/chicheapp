/**
 * Détection de plateforme pour l'écran d'installation (§9).
 *
 * Exposée en « store externe » (`useSyncExternalStore`) plutôt qu'en état
 * initialisé dans un effet : ce sont des lectures de l'environnement, pas de
 * l'état React, et le snapshot serveur neutre évite tout écart d'hydratation.
 */

/** Aucun changement à écouter : la plateforme ne varie pas dans une session. */
export const nePasSAbonner = () => () => {};

export type Plateforme = "ios" | "android" | "autre" | "inconnue";

export function lirePlateforme(): Plateforme {
  const ua = navigator.userAgent;

  // iPadOS 13+ se présente comme un Mac : on le rattrape par le tactile.
  const estIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (estIOS) return "ios";
  if (/Android/.test(ua)) return "android";
  return "autre";
}

export const plateformeServeur = (): Plateforme => "inconnue";

/** Écoute le passage en mode installé (l'utilisateur peut installer en cours de route). */
export function sAbonnerAffichage(onChange: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function lireEstInstallee(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // Safari iOS n'implémente pas display-mode et expose ce drapeau maison.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export const estInstalleeServeur = () => false;
