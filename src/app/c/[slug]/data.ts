import { cache } from "react";

import { getChicheBySlug } from "@/lib/chiche";
import { publicClient } from "@/lib/supabase/public";

/**
 * `cache()` déduplique l'appel entre `generateMetadata` et le rendu de la page,
 * qui ont tous deux besoin du chiche. Un seul aller-retour Supabase par requête
 * — le chemin du répondant est le plus sensible à la latence (§3).
 */
export const loadChiche = cache(async (slug: string) => {
  try {
    return await getChicheBySlug(publicClient(), slug);
  } catch {
    return null;
  }
});
