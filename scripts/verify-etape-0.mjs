#!/usr/bin/env node
/**
 * Critère de sortie de l'Étape 0 (chiche-plan.md §10) :
 *
 *   « get_challenge_by_slug et submit_response fonctionnent depuis un client
 *     anon, et un select * from challenges en anonyme renvoie zéro ligne. »
 *
 * Ce script vérifie exactement ça sur le projet Supabase configuré dans
 * .env.local. Il crée un chiche de test via une session anonyme, puis attaque
 * la base avec un client `anon` vierge.
 *
 * Usage : npm run verify:etape-0
 */
import { createClient } from "@supabase/supabase-js";

let fichierCharge = null;
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
    fichierCharge = f;
    break;
  } catch {
    // fichier absent, on essaie le suivant
  }
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Distinguer « pas de fichier » de « variable laissée vide » : les deux
// produisent la même panne mais n'appellent pas du tout le même geste.
if (!fichierCharge) {
  console.error(
    "✗ Aucun fichier .env.local ni .env trouvé.\n" +
      "  Copie .env.example vers .env.local et renseigne-le.",
  );
  process.exit(1);
}

const vides = [
  ["NEXT_PUBLIC_SUPABASE_URL", URL],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", ANON],
]
  .filter(([, valeur]) => !valeur)
  .map(([nom]) => nom);

if (vides.length) {
  console.error(
    `✗ ${fichierCharge} est bien lu, mais ${vides.join(" et ")} ${
      vides.length > 1 ? "sont vides" : "est vide"
    }.\n` +
      "  Les valeurs sont dans le dashboard Supabase : Settings > API.",
  );
  process.exit(1);
}

const results = [];
const check = (ok, label, detail = "") => {
  results.push({ ok, label, detail });
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? `\n    ${detail}` : ""}`);
};

// Interpolé tel quel : Math.floor refuse un BigInt.
const slug = `test-${process.hrtime.bigint() % 100000000n}`;
const noSession = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

// --- Mise en place : un chiche appartenant à une session anonyme ------------
const owner = createClient(URL, ANON, noSession);

const { data: signIn, error: signInErr } = await owner.auth.signInAnonymously();
if (signInErr) {
  console.error(
    `✗ signInAnonymously a échoué : ${signInErr.message}\n` +
      "  Active « Anonymous sign-ins » dans Supabase > Authentication > Sign In / Providers.",
  );
  process.exit(1);
}
check(true, "signInAnonymously crée une session (owner_id non nul)");

const { error: insertErr } = await owner.from("challenges").insert({
  owner_id: signIn.user.id,
  owner_token: `tok-${slug}`,
  slug,
  type: "group",
  title: "Chiche de vérification",
});
if (insertErr) {
  console.error(`✗ Insertion du chiche de test impossible : ${insertErr.message}`);
  process.exit(1);
}
check(true, "L'initiateur authentifié peut insérer son propre chiche");

// --- Le cœur du critère : ce que voit un `anon` vierge ----------------------
const anon = createClient(URL, ANON, noSession);

const { data: leak, error: leakErr } = await anon.from("challenges").select("*");
check(
  !leakErr && Array.isArray(leak) && leak.length === 0,
  "select * from challenges en anonyme renvoie zéro ligne",
  leakErr
    ? `erreur (acceptable, mais 0 ligne est le comportement attendu) : ${leakErr.message}`
    : `${leak?.length ?? "?"} ligne(s) renvoyée(s)`,
);

const { data: leakR, error: leakRErr } = await anon.from("responses").select("*");
check(
  !leakRErr && Array.isArray(leakR) && leakR.length === 0,
  "select * from responses en anonyme renvoie zéro ligne",
  leakRErr ? `erreur : ${leakRErr.message}` : `${leakR?.length ?? "?"} ligne(s)`,
);

// `admins` (migration 0013) porte une policy `select` pour `authenticated`,
// restreinte à `user_id = auth.uid()`. Rien pour `anon` : la liste des comptes
// qui peuvent lire les chiffres globaux n'a pas à être énumérable.
const { data: leakA, error: leakAErr } = await anon.from("admins").select("*");
check(
  !leakAErr && Array.isArray(leakA) && leakA.length === 0,
  "select * from admins en anonyme renvoie zéro ligne",
  leakAErr ? `erreur : ${leakAErr.message}` : `${leakA?.length ?? "?"} ligne(s)`,
);

// La migration 0011 ouvre `delete` sur `challenges` — le premier verbe
// destructif du schéma. Il vise `authenticated`, donc c'est un autre compte
// connecté qui doit être testé, pas `anon` (qui n'a aucune policy).
//
// Et surtout : un delete refusé par RLS ne lève AUCUNE erreur, il touche zéro
// ligne et rend un succès. La vérification porte donc sur la survie de la
// ligne, jamais sur le retour de l'appel.
const autre = createClient(URL, ANON, noSession);
const { error: autreSignInErr } = await autre.auth.signInAnonymously();
if (autreSignInErr) {
  console.error(`✗ Seconde session anonyme impossible : ${autreSignInErr.message}`);
  process.exit(1);
}
await autre.from("challenges").delete().eq("slug", slug);
const { data: survivant } = await owner
  .from("challenges")
  .select("slug")
  .eq("slug", slug);
check(
  Array.isArray(survivant) && survivant.length === 1,
  "un autre utilisateur authentifié ne peut pas supprimer ce chiche",
  `${survivant?.length ?? "?"} ligne(s) après la tentative`,
);

const { data: read, error: readErr } = await anon.rpc("get_challenge_by_slug", {
  p_slug: slug,
});
check(
  !readErr && read?.title === "Chiche de vérification",
  "get_challenge_by_slug fonctionne depuis un client anon",
  readErr?.message ?? "",
);
check(
  !readErr && read !== null && !("owner_id" in read) && !("owner_token" in read),
  "get_challenge_by_slug n'expose ni owner_id ni owner_token",
);

const { error: writeErr } = await anon.rpc("submit_response", {
  p_slug: slug,
  p_display_name: "Sofia",
  p_answer: "chiche",
});
check(!writeErr, "submit_response fonctionne depuis un client anon", writeErr?.message ?? "");

const { data: reread } = await anon.rpc("get_challenge_by_slug", { p_slug: slug });
check(
  reread?.responses?.length === 1 && reread.responses[0].name === "Sofia",
  "La réponse est relue par get_challenge_by_slug (preuve sociale)",
  `responses = ${JSON.stringify(reread?.responses ?? null)}`,
);

// --- Garde-fous de submit_response -----------------------------------------
const { error: badName } = await anon.rpc("submit_response", {
  p_slug: slug,
  p_display_name: "   ",
  p_answer: "chiche",
});
check(!!badName, "submit_response rejette un prénom vide", badName?.message ?? "aucune erreur levée");

const { error: badSlug } = await anon.rpc("submit_response", {
  p_slug: "slug-inexistant",
  p_display_name: "Paul",
  p_answer: "chiche",
});
check(!!badSlug, "submit_response rejette un slug inconnu", badSlug?.message ?? "aucune erreur levée");

// --- Limitation de débit (§11.3) -------------------------------------------
// Le plafond (IP, chiche) est de 8 par heure. Une réponse a déjà été envoyée
// plus haut : on en pousse 7 de plus, la 8e doit passer et la 9e être refusée.
let refusee = null;
for (let i = 0; i < 8 && !refusee; i++) {
  const { error } = await anon.rpc("submit_response", {
    p_slug: slug,
    p_display_name: `Testeur ${i}`,
    p_answer: "chiche",
  });
  if (error) refusee = { rang: i + 2, message: error.message };
}

check(
  refusee !== null && /rate_limited/.test(refusee.message),
  "submit_response applique la limitation de débit par (IP, chiche)",
  refusee
    ? `refus à la ${refusee.rang}e soumission : ${refusee.message}`
    : "aucune soumission refusée après 9 tentatives — la limite ne s'applique pas" +
      " (attendu si le client n'est pas derrière le proxy Supabase, ex. base locale)",
);

// --- Fonctions internes fermées à anon (migrations 0009 et 0010) ------------
// `revoke ... from public` ne suffit pas : Supabase accorde `execute` à `anon`
// nominativement, par privilèges par défaut. Une fonction interne reste donc
// appelable avec la clé anon tant qu'on ne l'a pas révoquée nominativement.
// `reclamer_digests` l'était, et l'appeler étouffe les notifications de tous
// les utilisateurs tout en renvoyant leurs chiches. Ce contrôle est le filet.
const interdites = [
  // Fenêtres énormes : si le droit d'appel passait, aucun digest ne serait
  // réclamé pour autant — on teste la porte, pas son effet.
  ["reclamer_digests", { p_quiet: "999 hours", p_max_attente: "999 hours" }],
  [
    "enregistrer_abonnement_push",
    { p_endpoint: `https://verif.chiche.invalid/${slug}`, p_p256dh: "x", p_auth: "y" },
  ],
  ["ip_demandeur", {}],
  // Migration 0013. Elle renvoie les chiffres de tous les utilisateurs.
  ["stats_globales", {}],
];

for (const [fn, args] of interdites) {
  const { error } = await anon.rpc(fn, args);
  // Une fonction absente rejette aussi, et son corps peut rejeter avant les
  // droits : seul un refus de permission prouve que la porte est fermée.
  const refusee = !!error && /permission denied/i.test(error.message);
  check(
    refusee,
    `${fn} est fermée à anon`,
    refusee
      ? error.message
      : error
        ? `rejet mais PAS sur les droits : ${error.code} — ${error.message}`
        : "APPEL ACCEPTÉ AVEC LA CLÉ ANON — fuite",
  );
}

// --- Le garde de stats_globales (migration 0013) ----------------------------
// La révocation ci-dessus ne protège que de `anon`. `authenticated` garde le
// droit d'appel — il le faut, la fonction sert une session connectée — donc
// c'est le `raise exception` de son corps qui fait le tri. Sans lui, n'importe
// quelle session anonyme obtiendrait les chiffres globaux : volumes, taux
// d'acceptation, délais de réponse de tous les utilisateurs.
//
// `owner` est authentifié (session anonyme = rôle `authenticated`) et n'est pas
// dans `admins` : c'est exactement le cas à refuser.
const { data: statsFuite, error: statsErr } = await owner.rpc("stats_globales");
check(
  !!statsErr && /acces_refuse/.test(statsErr.message),
  "stats_globales refuse une session authentifiée non admin",
  statsErr
    ? statsErr.message
    : `APPEL ACCEPTÉ SANS ÊTRE ADMIN — fuite : ${JSON.stringify(statsFuite)?.slice(0, 120)}`,
);

// --- Nettoyage --------------------------------------------------------------
if (SERVICE) {
  const admin = createClient(URL, SERVICE, noSession);
  const { error } = await admin.from("challenges").delete().eq("slug", slug);
  console.log(error ? `\n! Nettoyage échoué : ${error.message}` : `\n· Chiche de test supprimé (${slug})`);
} else {
  console.log(
    `\n· Chiche de test conservé (slug ${slug}) — renseigne SUPABASE_SERVICE_ROLE_KEY pour le nettoyage automatique.`,
  );
}

const failed = results.filter((r) => !r.ok);
console.log(
  failed.length
    ? `\n✗ Étape 0 non validée — ${failed.length}/${results.length} vérification(s) en échec.`
    : `\n✓ Étape 0 validée — ${results.length}/${results.length} vérifications passées.`,
);
process.exit(failed.length ? 1 : 0);
