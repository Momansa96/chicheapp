/**
 * Service worker du shell installé (chiche-plan.md §4, §10 étape 3).
 *
 * RÈGLE NON NÉGOCIABLE : ce worker ne doit JAMAIS répondre pour `/c/*`.
 * Un répondant servi depuis le cache verrait un compteur périmé ou une page
 * vide — un bug fantôme très coûteux à diagnostiquer.
 *
 * Deux verrous indépendants, volontairement redondants :
 *   1. l'enregistrement se fait avec `scope: "/app"` (voir EnregistrerSW.tsx),
 *      donc le navigateur ne soumet même pas `/c/*` à ce worker ;
 *   2. le gestionnaire `fetch` ci-dessous sort immédiatement pour toute URL
 *      hors `/app`, au cas où le scope serait un jour élargi par erreur.
 */
const CACHE = "chiche-shell-v1";

self.addEventListener("install", () => {
  // Pas de pré-cache : `addAll` rejette en bloc si une seule requête échoue,
  // et le worker ne s'installe alors jamais. Le cache se remplit à l'usage.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) =>
        Promise.all(noms.filter((nom) => nom !== CACHE).map((nom) => caches.delete(nom))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const requete = event.request;
  if (requete.method !== "GET") return;

  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;

  // Le verrou n°2. `/app` et rien d'autre : ni `/c/*`, ni `/r/*` (résultats,
  // qui doivent être frais par construction), ni la landing.
  if (url.pathname !== "/app" && !url.pathname.startsWith("/app/")) return;

  // Réseau d'abord : le dashboard affiche des réponses qui arrivent en
  // continu, une version cachée servie par défaut serait toujours en retard.
  // Le cache n'est qu'un filet hors ligne.
  event.respondWith(
    fetch(requete)
      .then((reponse) => {
        if (reponse.ok) {
          const copie = reponse.clone();
          caches.open(CACHE).then((cache) => cache.put(requete, copie));
        }
        return reponse;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE);
        return (
          (await cache.match(requete)) ??
          (await cache.match("/app")) ??
          new Response("Hors ligne", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      }),
  );
});

/**
 * Purge demandée à la déconnexion : le cache contient des pages du dashboard,
 * donc des prénoms et des chiches qui n'ont rien à faire là une fois
 * l'utilisateur parti — a fortiori sur un appareil partagé.
 */
self.addEventListener("message", (event) => {
  if (event.data?.type === "purge") {
    event.waitUntil(caches.delete(CACHE));
  }
});

/**
 * Réception d'un digest (§10 étape 4).
 *
 * Le serveur envoie déjà un message agrégé — « Marie et Paul relèvent ton
 * chiche » — jamais une notification par réponse. Le `tag` par chiche fait que
 * deux digests successifs sur le même chiche se remplacent au lieu de
 * s'empiler.
 */
self.addEventListener("push", (event) => {
  if (!event.data) return;

  let charge;
  try {
    charge = event.data.json();
  } catch {
    return;
  }

  event.waitUntil(
    self.registration.showNotification(charge.title ?? "Chiche", {
      body: charge.body ?? "",
      icon: "/icons/icon-192.png",
      // Le badge n'est PAS l'icône : Android n'en lit que le canal alpha et
      // peint tout pixel opaque en blanc. Avec `icon-192.png` et sa tuile
      // crème pleine, la barre d'état affichait un carré blanc.
      badge: "/icons/badge-96.png",
      tag: charge.url ?? "chiche",
      renotify: true,
      data: { url: charge.url ?? "/app" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const cible = event.notification.data?.url ?? "/app";

  // Réutiliser un onglet déjà ouvert sur le shell plutôt que d'en empiler un
  // nouveau à chaque notification.
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((fenetres) => {
        for (const fenetre of fenetres) {
          if (new URL(fenetre.url).pathname.startsWith("/app") && "focus" in fenetre) {
            return fenetre.navigate(cible).then((f) => f?.focus());
          }
        }
        return self.clients.openWindow(cible);
      }),
  );
});
