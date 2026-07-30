import { nanoid } from "nanoid";

import type { SupabaseClient } from "@supabase/supabase-js";

/** Types de chiche. Le modèle de données est identique pour les deux (§10). */
export type ChicheType = "group" | "one_to_one";

export type ChicheStatus = "open" | "closed";

/** Réponse telle que la renvoie `get_challenge_by_slug` — jamais plus. */
export type ChicheResponse = {
  name: string;
  answer: string;
};

/** Vue publique d'un chiche. Ni `owner_id`, ni `owner_token`, ni `slug`. */
export type PublicChiche = {
  title: string;
  type: ChicheType;
  config: ChicheConfig;
  status: ChicheStatus;
  created_at: string;
  responses: ChicheResponse[];
};

/** Réponse vue par l'initiateur : porte en plus la date d'arrivée. */
export type OwnerResponse = ChicheResponse & { created_at: string };

/** Vue de l'initiateur, ouverte par `owner_token`. Ajoute le slug et les dates. */
export type OwnerChiche = Omit<PublicChiche, "responses"> & {
  slug: string;
  responses: OwnerResponse[];
};

/** Options d'un chiche. */
export type ChicheConfig = {
  emoji?: string;
  /**
   * Prénom du destinataire, pour les chiches `one_to_one` (§10 étape 5).
   *
   * Vit dans `config` et non dans une colonne : le type 1-to-1 est une variante
   * d'interface, le modèle de données reste strictement identique à celui du
   * type groupe.
   */
  destinataire?: string;
};

/** Les deux seules réponses possibles — voir le vocabulaire figé (§2). */
export const ANSWER_YES = "chiche";
export const ANSWER_LATER = "une_autre_fois";

/**
 * Palette d'emojis et limites de saisie.
 *
 * Ici et non dans le formulaire de création : l'écran de modification écrit
 * les mêmes colonnes. Deux jeux d'emojis ou deux longueurs maximales
 * divergentes ne se verraient qu'au moment où quelqu'un corrige une faute de
 * frappe — c'est-à-dire jamais en test.
 */
export const EMOJIS = ["🫘", "🍻", "🎬", "🏔️", "🍕", "🎉", "☕", "🏃"];
export const MAX_TITLE = 140;
export const MAX_DESTINATAIRE = 40;

/**
 * Le slug est une frontière de sécurité, pas un identifiant cosmétique (§5) :
 * il est la seule chose qui protège l'accès à un chiche. 10 caractères
 * nanoid ≈ 64 bits d'entropie — ne pas raccourcir.
 */
export function newSlug(): string {
  return nanoid(10);
}

/** Jeton de récupération hors session, pour la frontière Safari ↔ PWA iOS (§6). */
export function newOwnerToken(): string {
  return nanoid(32);
}

/**
 * Garantit une session (anonyme si besoin) pour l'initiateur.
 *
 * `signInAnonymously()` crée une vraie ligne dans `auth.users`, donc
 * `challenges.owner_id` est renseigné dès le premier chiche. La conversion en
 * compte réel par OTP conserve le même UUID : aucune migration de données.
 */
export async function ensureSession(supabase: SupabaseClient) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) return session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

/**
 * Crée un chiche depuis le navigateur de l'initiateur.
 *
 * Passe par l'insert direct (policy « owner inserts own challenges ») et non
 * par une RPC : l'initiateur est authentifié, RLS suffit et contrôle déjà que
 * `owner_id = auth.uid()`.
 *
 * Retourne le slug et le token, tous deux nécessaires à l'écran de résultats.
 */
export async function createChiche(
  supabase: SupabaseClient,
  input: { title: string; type?: ChicheType; config?: ChicheConfig },
): Promise<{ slug: string; ownerToken: string }> {
  const user = await ensureSession(supabase);
  if (!user) throw new Error("Session introuvable");

  // `slug` est unique en base : en cas de collision nanoid (très improbable
  // à 64 bits) on retente plutôt que de renvoyer une erreur à l'utilisateur.
  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = newSlug();
    const ownerToken = newOwnerToken();

    const { error } = await supabase.from("challenges").insert({
      owner_id: user.id,
      owner_token: ownerToken,
      slug,
      type: input.type ?? "group",
      title: input.title.trim(),
      config: input.config ?? {},
    });

    if (!error) return { slug, ownerToken };
    if (error.code !== "23505") throw error; // 23505 = unique_violation
  }

  throw new Error("Impossible de générer un slug unique");
}

/**
 * Clôt ou rouvre un chiche.
 *
 * Clore n'est pas supprimer : le lien reste vivant. `get_challenge_by_slug` ne
 * filtre pas sur le statut, seul `submit_response` refuse d'écrire sur un
 * chiche clos (§7) — le répondant qui rouvre la conversation lit donc « Ce
 * chiche est clos » au lieu de tomber sur une page d'erreur.
 *
 * Passe par un update direct : la policy « owner updates own challenges »
 * (migration 0002) contrôle déjà `owner_id = auth.uid()`.
 */
export async function definirStatut(
  supabase: SupabaseClient,
  slug: string,
  status: ChicheStatus,
): Promise<void> {
  const { data, error } = await supabase
    .from("challenges")
    .update({ status })
    .eq("slug", slug)
    .select("slug");
  if (error) throw error;
  garantirLigneTouchee(data);
}

/**
 * Corrige le titre et l'emoji d'un chiche déjà lancé.
 *
 * `config` est écrite en entier, jamais fusionnée côté base : un `update`
 * jsonb remplace la valeur, donc l'appelant doit fournir la config complète
 * sous peine de perdre `destinataire` au passage.
 *
 * Ce que ça ne rattrape pas : l'aperçu déjà parti dans une conversation.
 * WhatsApp met en cache par URL, et notre image OG porte un `s-maxage` de dix
 * minutes — le lien déjà envoyé garde donc l'ancien titre. La correction vaut
 * pour la page et pour les partages suivants.
 */
export async function modifierChiche(
  supabase: SupabaseClient,
  slug: string,
  champs: { title: string; config: ChicheConfig },
): Promise<void> {
  const { data, error } = await supabase
    .from("challenges")
    .update({ title: champs.title.trim(), config: champs.config })
    .eq("slug", slug)
    .select("slug");
  if (error) throw error;
  garantirLigneTouchee(data);
}

/**
 * Marque un chiche comme vu à l'instant par son initiateur (migration 0012).
 *
 * Alimente la pastille de non-lu du tableau de bord. Appelée depuis l'écran de
 * détail, seul endroit où l'on sait que l'initiateur regarde vraiment ses
 * réponses — le tableau de bord, lui, ne montre qu'un compteur.
 */
export async function marquerVu(
  supabase: SupabaseClient,
  slug: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("challenges")
    .update({ seen_at: new Date().toISOString() })
    .eq("slug", slug)
    .select("slug");
  if (error) throw error;
  garantirLigneTouchee(data);
}

/**
 * Supprime un chiche, et ses réponses par cascade (migration 0001).
 *
 * Geste destructif et non réversible : le lien déjà partagé devient mort.
 * L'interface ne l'offre donc jamais sans filet — voir `ListeChiches`.
 */
export async function supprimerChiche(
  supabase: SupabaseClient,
  slug: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("challenges")
    .delete()
    .eq("slug", slug)
    .select("slug");
  if (error) throw error;
  garantirLigneTouchee(data);
}

/**
 * Une écriture que RLS refuse ne lève AUCUNE erreur : elle ne touche zéro
 * ligne et rend un succès. Sans ce garde, une policy manquante — `delete`
 * l'était jusqu'à la migration 0011 — se manifeste par un chiche qui disparaît
 * de l'écran puis réapparaît au rechargement, sans trace ni message. D'où le
 * `.select()` sur chaque écriture : il transforme le silence en erreur, que
 * l'interface peut alors annoncer et défaire.
 */
function garantirLigneTouchee(data: unknown[] | null): void {
  if (!data || data.length === 0) {
    throw new Error("Écriture refusée : aucune ligne touchée");
  }
}

/** Résultats pour l'initiateur hors session — voir migration 0004. */
export async function getResultsByToken(
  supabase: SupabaseClient,
  slug: string,
  token: string,
): Promise<OwnerChiche | null> {
  const { data, error } = await supabase.rpc("get_results_by_token", {
    p_slug: slug,
    p_token: token,
  });
  if (error) throw error;
  return (data as OwnerChiche | null) ?? null;
}

/** Lecture publique par slug — le seul chemin de lecture pour `anon`. */
export async function getChicheBySlug(
  supabase: SupabaseClient,
  slug: string,
): Promise<PublicChiche | null> {
  const { data, error } = await supabase.rpc("get_challenge_by_slug", {
    p_slug: slug,
  });
  if (error) throw error;
  return (data as PublicChiche | null) ?? null;
}

/** Motifs de refus levés par `submit_response` (§7, §11.3). */
export type MotifRefus =
  | "rate_limited"
  | "challenge_not_found"
  | "invalid_name"
  | "inconnu";

export class RefusReponse extends Error {
  constructor(readonly motif: MotifRefus) {
    super(motif);
    this.name = "RefusReponse";
  }
}

/** Écriture publique — le seul chemin d'insertion dans `responses` pour `anon`. */
export async function submitResponse(
  supabase: SupabaseClient,
  slug: string,
  displayName: string,
  answer: string,
): Promise<void> {
  const { error } = await supabase.rpc("submit_response", {
    p_slug: slug,
    p_display_name: displayName,
    p_answer: answer,
  });
  if (!error) return;

  // Postgres remonte ses `raise exception` dans le message : on les normalise
  // ici pour que l'interface n'ait pas à faire de correspondance de chaînes.
  const motif: MotifRefus = /rate_limited/.test(error.message)
    ? "rate_limited"
    : /challenge_not_found/.test(error.message)
      ? "challenge_not_found"
      : /invalid_name/.test(error.message)
        ? "invalid_name"
        : "inconnu";

  throw new RefusReponse(motif);
}
