#!/usr/bin/env node
/**
 * Génère une paire de clés VAPID pour le Web Push (§10 étape 4).
 *
 * À lancer une seule fois par environnement. Changer ces clés invalide TOUS
 * les abonnements existants : les navigateurs ont mémorisé la clé publique au
 * moment de `pushManager.subscribe`, et refuseront les envois signés par une
 * autre. En cas de rotation, il faut vider `push_subscriptions` et réabonner.
 */
import webpush from "web-push";

const { publicKey, privateKey } = webpush.generateVAPIDKeys();

console.log(`
Clés VAPID générées. À placer dans .env.local, et côté Supabase en secrets
de l'Edge Function (Project Settings > Edge Functions > Secrets).

  NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}

Secrets Supabase (jamais côté client) :

  VAPID_PUBLIC_KEY=${publicKey}
  VAPID_PRIVATE_KEY=${privateKey}
  VAPID_SUBJECT=mailto:contact@chiche.app
`);