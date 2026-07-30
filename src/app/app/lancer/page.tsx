import type { Metadata } from "next";

import { LancerForm } from "@/components/LancerForm";

export const metadata: Metadata = {
  title: "Lancer un chiche",
  robots: { index: false, follow: false },
};

/**
 * Création d'un chiche, depuis l'app installée.
 *
 * Doublon apparent de la landing, qui porte le même formulaire — et pourtant
 * la seule façon de créer un chiche sans sortir de l'app. Le `scope` du
 * manifest vaut `/app` : toute navigation hors de ce périmètre est rendue par
 * le navigateur, avec sa barre d'URL en haut et sa barre d'outils en bas
 * (Android l'ouvre dans un onglet incrusté, iOS bascule dans Safari). L'en-tête
 * du shell pointait sur `/`, donc le geste central du produit éjectait de
 * l'app à chaque fois.
 *
 * Élargir le `scope` aurait été la correction évidente et la mauvaise : `/c/[slug]`
 * tomberait alors dans le périmètre de l'app installée, donc sous le service
 * worker, et un répondant recevrait un chiche servi depuis le cache.
 *
 * La landing reste inchangée : elle s'adresse à qui n'a rien installé, et
 * garde son titre, son argumentaire et son lien de retour.
 */
export default function LancerDansLApp() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-5 py-8">
      <h1 className="text-2xl font-bold">Lancer un chiche</h1>
      <LancerForm destination="app" />
    </main>
  );
}
