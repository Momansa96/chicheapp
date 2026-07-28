/**
 * Envoi des digests de notifications (chiche-plan.md §10 étape 4).
 *
 * Déclenchée par une tâche planifiée toutes les minutes (Supabase > Cron), et
 * non par un trigger sur `responses` : un trigger par ligne ne sait pas
 * batcher, or le batching est exigé dès le départ. Voir la migration 0006.
 *
 * Secrets attendus (Project Settings > Edge Functions > Secrets) :
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
 */
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

import { construireMessage, type Digest } from "./message.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:contact@chiche.app",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

Deno.serve(async () => {
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });

  // Réclame et marque notifié dans la même instruction : deux exécutions
  // concurrentes ne peuvent pas envoyer deux fois le même digest.
  const { data, error } = await supabase.rpc("reclamer_digests");
  if (error) {
    console.error("reclamer_digests", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const digests = (data ?? []) as Digest[];
  let envoyes = 0;
  let expires = 0;

  for (const digest of digests) {
    const { data: abonnements } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("user_id", digest.owner_id);

    if (!abonnements?.length) continue;

    const payload = JSON.stringify(construireMessage(digest));

    for (const abonnement of abonnements) {
      try {
        await webpush.sendNotification(
          {
            endpoint: abonnement.endpoint,
            keys: { p256dh: abonnement.p256dh, auth: abonnement.auth },
          },
          payload,
        );
        envoyes++;
      } catch (cause) {
        const status = (cause as { statusCode?: number })?.statusCode;

        // 404/410 : l'abonnement a été révoqué côté navigateur (app
        // désinstallée, permission retirée). Le garder ferait échouer chaque
        // envoi suivant indéfiniment.
        if (status === 404 || status === 410) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", abonnement.endpoint);
          expires++;
        } else {
          console.error("sendNotification", status, cause);
        }
      }
    }
  }

  return new Response(
    JSON.stringify({ digests: digests.length, envoyes, expires }),
    { headers: { "Content-Type": "application/json" } },
  );
});
