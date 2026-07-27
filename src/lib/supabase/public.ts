import { createClient } from "@supabase/supabase-js";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Client de la page publique `/c/[slug]` — rôle `anon` strict.
 *
 * Volontairement sans cookies et sans persistance : le répondant n'a jamais de
 * compte, et une session qui fuiterait sur cette surface ferait diverger le
 * rendu SSR selon le visiteur (donc selon ce que voit le crawler WhatsApp).
 *
 * `anon` n'a aucune policy RLS : les seuls appels qui aboutissent avec ce
 * client sont les deux RPC security definer (§7 du plan).
 */
export function publicClient() {
  return createClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
