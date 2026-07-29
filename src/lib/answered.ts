/**
 * Drapeau « j'ai déjà répondu à ce chiche », adossé à localStorage.
 *
 * Anti-doublon assumé, pas de la sécurité (§6) : quelqu'un de déterminé votera
 * plusieurs fois. Ça suffit à produire un compteur crédible entre amis.
 *
 * Modélisé en store externe plutôt qu'en `useState` + effet : localStorage
 * *est* un système externe, et c'est ce que `useSyncExternalStore` attend —
 * ça évite au passage tout décalage d'hydratation, le snapshot serveur étant
 * `null` par construction.
 *
 * Le prénom est mémorisé à côté de la réponse, dans une clé séparée. C'est ce
 * qui permet à « Finalement, chiche ! » de tenir en un seul tap même après un
 * rechargement, sans changer le type du snapshot : `readAnswered` renvoie
 * toujours une string nue, comparable par valeur.
 */
const listeners = new Set<() => void>();

const key = (slug: string) => `chiche:answered:${slug}`;
const keyNom = (slug: string) => `chiche:nom:${slug}`;

function prevenir() {
  for (const listener of listeners) listener();
}

export function subscribeAnswered(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Le snapshot est une string (ou null) : comparable par valeur, donc stable. */
export function readAnswered(slug: string): string | null {
  try {
    return window.localStorage.getItem(key(slug));
  } catch {
    return null; // navigation privée, stockage bloqué
  }
}

/** Snapshot serveur : on ne sait rien avant l'hydratation. */
export function readAnsweredOnServer(): null {
  return null;
}

/**
 * Prénom saisi lors de la réponse précédente.
 *
 * À n'appeler que depuis un gestionnaire d'événement, jamais pendant le rendu :
 * le serveur ne peut pas le connaître, et le lire au rendu rouvrirait le
 * décalage d'hydratation que `useSyncExternalStore` ferme.
 */
export function readNom(slug: string): string | null {
  try {
    return window.localStorage.getItem(keyNom(slug));
  } catch {
    return null;
  }
}

export function writeAnswered(slug: string, answer: string, nom?: string) {
  try {
    window.localStorage.setItem(key(slug), answer);
    if (nom) window.localStorage.setItem(keyNom(slug), nom);
  } catch {
    // Stockage indisponible : le répondant pourra revoter, c'est acceptable.
  }
  prevenir();
}

/** Rend la main au formulaire. Ne touche pas aux lignes déjà en base. */
export function clearAnswered(slug: string) {
  try {
    window.localStorage.removeItem(key(slug));
  } catch {
    // Rien à défaire si le stockage est indisponible.
  }
  prevenir();
}
