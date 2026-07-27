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
        router.replace("/app");
        router.refresh();
      }}
      className="text-sm text-muted underline-offset-4 hover:underline disabled:opacity-40"
    >
      {pending ? "Déconnexion…" : "Me déconnecter"}
    </button>
  );
}
