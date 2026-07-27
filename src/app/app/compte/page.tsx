import type { Metadata } from "next";
import Link from "next/link";

import { ConversionCompte } from "@/components/ConversionCompte";
import { DeconnexionBouton } from "@/components/DeconnexionBouton";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mon compte",
  robots: { index: false, follow: false },
};

/**
 * On ne demande le compte qu'ici : après avoir livré la valeur, au moment où
 * l'utilisateur veut quelque chose en retour — retrouver ses chiches, et
 * bientôt être prévenu quand quelqu'un relève (§8).
 */
export default async function ComptePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Un compte réel : session anonyme convertie, ou reconnexion sur un
  // nouvel appareil.
  if (user && !user.is_anonymous && user.email) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-10">
        <h1 className="text-2xl font-bold">Mon compte</h1>
        <p className="rounded-2xl bg-surface px-4 py-4 text-sm">
          Connecté avec <strong className="font-semibold">{user.email}</strong>
        </p>
        <p className="text-sm text-muted">
          Tes chiches te suivent d&apos;un appareil à l&apos;autre.
        </p>
        <div className="flex flex-col items-center gap-4">
          <Link
            href="/app"
            className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background"
          >
            Voir mes chiches
          </Link>
          <DeconnexionBouton />
        </div>
      </main>
    );
  }

  const mode = user?.is_anonymous ? "conversion" : "connexion";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">
          {mode === "conversion" ? "Garde tes chiches" : "Me connecter"}
        </h1>
        <p className="text-sm text-muted">
          {mode === "conversion"
            ? "Ton compte rattache les chiches que tu as déjà lancés — rien n'est perdu, rien à refaire."
            : "Entre ton adresse : on t'envoie un code à 6 chiffres."}
        </p>
      </header>

      <ConversionCompte mode={mode} />
    </main>
  );
}
