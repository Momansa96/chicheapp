import Link from "next/link";

import { PoisChiche } from "@/components/PoisChiche";

/**
 * 404 du shell, distincte de celle de la racine.
 *
 * Sans elle, `notFound()` depuis `/app/c/[slug]` — un chiche supprimé depuis un
 * autre appareil, par exemple — rendait la page racine, dont le seul bouton
 * mène à `/`. Hors du `scope` du manifest : l'app installée basculait dans le
 * navigateur pour afficher une erreur.
 */
export default function AppNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-12 text-center">
      <PoisChiche humeur="triste" className="h-20 w-20 text-chiche/50" />
      <h1 className="text-xl font-bold">Ce chiche n&apos;est plus là</h1>
      <p className="text-sm text-muted">
        Il a peut-être été supprimé, ou lancé depuis un autre appareil.
      </p>
      <Link
        href="/app"
        className="mt-2 rounded-full border border-pois-fort px-6 py-3 font-semibold text-pois-fort transition hover:bg-pois-fort hover:text-background"
      >
        Retour à mes chiches
      </Link>
    </main>
  );
}
