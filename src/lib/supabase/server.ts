import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Client serveur adossé aux cookies, pour la surface authentifiée (`/app/*`)
 * et les Route Handlers de l'initiateur.
 *
 * Ne pas utiliser sur `/c/[slug]` : la page publique ne doit porter aucune
 * session — voir `publicClient()`.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appelé depuis un Server Component : le refresh de session est
          // assuré par le middleware, on peut ignorer.
        }
      },
    },
  });
}
