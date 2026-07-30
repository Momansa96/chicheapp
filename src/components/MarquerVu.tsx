"use client";

import { useEffect, useMemo } from "react";

import { marquerVu } from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";

/**
 * Marque le chiche comme vu, sans rien afficher.
 *
 * Monté par l'écran de détail : c'est le seul endroit où l'on sait que
 * l'initiateur lit vraiment ses réponses. Le faire depuis le tableau de bord
 * éteindrait la pastille de tous les chiches d'un coup, alors qu'on n'y voit
 * qu'un compteur.
 *
 * Marqué trois fois plutôt qu'une, et ce n'est pas de la superstition : à
 * l'ouverture, puis au passage en arrière-plan et au départ de l'écran, pour
 * couvrir les réponses arrivées par Realtime pendant que l'écran était ouvert.
 * Sans ces deux dernières passes, une réponse lue sous les yeux de
 * l'initiateur réapparaîtrait en non-lue dès qu'il revient à la liste.
 */
export function MarquerVu({ slug }: { slug: string }) {
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    // Un échec ne se voit pas à l'écran : au pire la pastille reste allumée,
    // ce qui invite à rouvrir. Rien à annoncer à l'utilisateur.
    const marquer = () => void marquerVu(supabase, slug).catch(console.error);

    marquer();

    const surVisibilite = () => {
      if (document.visibilityState === "hidden") marquer();
    };
    document.addEventListener("visibilitychange", surVisibilite);

    return () => {
      document.removeEventListener("visibilitychange", surVisibilite);
      marquer();
    };
  }, [supabase, slug]);

  return null;
}
