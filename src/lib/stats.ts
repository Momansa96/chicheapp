import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Le tableau de bord de fondateur (plan-stats.md).
 *
 * Miroir exact du `jsonb` que renvoie `stats_globales()` (migration 0013). Tout
 * y est agrégé : ni titre, ni slug, ni prénom, ni `owner_id` ne traversent cette
 * frontière — un écran de statistiques n'a pas besoin de savoir qui a lancé
 * quoi, et le produit ne stocke déjà les IP qu'en `md5(ip + sel)`.
 */

/** Une semaine de la tendance. `median_premiere` est en secondes, ou null. */
export type SemaineStats = {
  semaine: string;
  chiches: number;
  initiateurs: number;
  avec_reponse: number;
  median_premiere: number | null;
};

export type Stats = {
  genere_le: string;
  semaines: SemaineStats[];
  reponses_par_jour: { jour: string; reponses: number }[];
  volume: {
    chiches: number;
    reponses: number;
    moyenne_par_chiche: number;
    mediane_par_chiche: number | null;
    sans_reponse: number;
  };
  acceptation: { releves: number; autres: number; total: number };
  /** Délai médian jusqu'à la n-ième réponse. `rang` vaut 1, 3 ou 5. */
  delais: { rang: number; secondes: number | null; chiches: number }[];
  types: {
    type: string;
    chiches: number;
    moyenne_reponses: number;
    avec_reponse: number;
  }[];
  fin_de_vie: {
    ouverts: number;
    clos: number;
    expires_avec_reponses: number;
    expires_sans_reponse: number;
  };
  /** `jour` en ISO : 1 = lundi, 7 = dimanche. Heure locale Europe/Paris. */
  creation_par_jour: { jour: number; chiches: number }[];
  creation_par_heure: { heure: number; chiches: number }[];
  boucle: { avec_reponse: number; ouverts: number };
};

/**
 * Suis-je admin ?
 *
 * Une lecture ordinaire, sous RLS : la policy de la migration 0013 restreint à
 * `user_id = auth.uid()`, donc la question ne peut porter que sur soi-même. Une
 * session non admin obtient zéro ligne, sans erreur — c'est le comportement
 * normal de RLS, pas une panne.
 */
export async function estAdmin(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.from("admins").select("user_id").limit(1);
  return (data?.length ?? 0) > 0;
}

/**
 * Les chiffres globaux, ou `null` si l'appelant n'y a pas droit.
 *
 * Le refus est un cas normal et non une panne : c'est ce que voit toute session
 * qui n'est pas dans `admins`, et l'écran le traduit en 404 plutôt qu'en « accès
 * refusé » — un écran qui s'annonce est un écran qu'on cherche à ouvrir.
 *
 * Toute autre erreur remonte : une migration non appliquée ou une base
 * injoignable doit se voir, pas se déguiser en page absente.
 */
export async function lireStats(supabase: SupabaseClient): Promise<Stats | null> {
  const { data, error } = await supabase.rpc("stats_globales");

  if (!error) return data as Stats;

  // Deux refus distincts, et il faut les reconnaître tous les deux : le garde
  // du corps de la fonction (`acces_refuse`) pour une session authentifiée sans
  // droits, et le refus de privilège pour une session absente ou `anon`.
  if (/acces_refuse/.test(error.message) || /permission denied/i.test(error.message)) {
    return null;
  }

  throw error;
}

/** Part en pourcentage, arrondie, ou `null` quand le dénominateur est nul. */
export function part(numerateur: number, denominateur: number): number | null {
  return denominateur > 0 ? Math.round((numerateur / denominateur) * 100) : null;
}
