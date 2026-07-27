import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Rafraîchit la session Supabase du shell installé.
 *
 * Le matcher est volontairement limité à `/app` : la page publique `/c/[slug]`
 * ne doit porter aucune session, et tout traitement supplémentaire sur cette
 * route ajoute de la latence sur le chemin critique du répondant.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL(), SUPABASE_ANON_KEY(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Ne pas retirer : c'est cet appel qui déclenche le refresh du token.
  await supabase.auth.getUser();

  return response;
}

// `/app` est listé explicitement en plus de `/app/:path*` : le dashboard est à
// la racine du shell, et c'est aussi le `start_url` de la PWA (§9). Ne jamais
// élargir ce matcher à `/c/*` — la page publique doit rester sans session.
export const config = {
  matcher: ["/app", "/app/:path*"],
};
