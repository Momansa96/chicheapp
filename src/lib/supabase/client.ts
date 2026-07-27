import { createBrowserClient } from "@supabase/ssr";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Client navigateur du shell installé (`/app/*`) : session persistante,
 * cookies partagés avec le serveur.
 *
 * Ne pas utiliser sur la page publique `/c/[slug]` — voir `publicClient()`.
 */
export function createClient() {
  return createBrowserClient(SUPABASE_URL(), SUPABASE_ANON_KEY());
}
