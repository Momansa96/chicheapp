"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker, et seulement pour le shell.
 *
 * Ce composant n'est monté que depuis `src/app/app/layout.tsx` : rien ne doit
 * l'appeler depuis la landing ou depuis `/c/[slug]`.
 *
 * Le script est servi depuis `/sw.js` mais enregistré avec `scope: "/app"`.
 * C'est possible sans en-tête `Service-Worker-Allowed` parce qu'on *restreint*
 * le scope : un worker peut toujours couvrir moins que son répertoire, jamais
 * plus. Déplacer le fichier ou élargir ce scope casserait la règle non
 * négociable du §4.
 */
export function EnregistrerSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js", { scope: "/app" }).catch((cause) => {
      // Pas de service worker = pas d'installation ni de push, mais le shell
      // reste parfaitement utilisable en ligne. Rien à signaler à l'utilisateur.
      console.warn("Service worker non enregistré", cause);
    });
  }, []);

  return null;
}
