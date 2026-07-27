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
 */
const listeners = new Set<() => void>();

const key = (slug: string) => `chiche:answered:${slug}`;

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

export function writeAnswered(slug: string, answer: string) {
  try {
    window.localStorage.setItem(key(slug), answer);
  } catch {
    // Stockage indisponible : le répondant pourra revoter, c'est acceptable.
  }
  for (const listener of listeners) listener();
}
