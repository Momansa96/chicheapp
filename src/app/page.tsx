/**
 * Placeholder d'Étape 0. La vraie landing (« Lance un chiche ») et la boucle
 * verticale complète arrivent à l'Étape 1 — voir chiche-plan.md §10.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="text-5xl" role="img" aria-label="Pois chiche">
        🫘
      </span>
      <h1 className="text-2xl font-semibold">Chiche</h1>
      <p className="max-w-sm text-sm text-black/60 dark:text-white/60">
        Fondations en place. La boucle « lancer un chiche → partager → relever »
        arrive à l&apos;Étape&nbsp;1.
      </p>
    </main>
  );
}
