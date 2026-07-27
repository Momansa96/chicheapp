"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function DeconnexionBouton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await createClient().auth.signOut();

        // Le cache du shell contient des pages de dashboard — donc des chiches
        // et des prénoms. Elles n'ont rien à y faire une fois l'utilisateur
        // parti, a fortiori sur un appareil partagé.
        navigator.serviceWorker?.controller?.postMessage({ type: "purge" });

        router.replace("/app");
        router.refresh();
      }}
      className="text-sm text-muted underline-offset-4 hover:underline disabled:opacity-40"
    >
      {pending ? "Déconnexion…" : "Me déconnecter"}
    </button>
  );
}
