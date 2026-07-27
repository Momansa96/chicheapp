"use client";

import { useEffect, useMemo, useState } from "react";

import type { ChicheType, OwnerResponse } from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";

import { descripteur } from "@/lib/types-chiche";

import { ListeReponses } from "./ListeReponses";

/** Ligne brute de `responses` telle qu'elle arrive dans le payload Realtime. */
type ResponseRow = {
  display_name: string;
  answer: string;
  created_at: string;
};

/**
 * Résultats en direct pour l'initiateur authentifié.
 *
 * `postgres_changes` applique les policies RLS du rôle abonné : c'est
 * « owner reads own responses » (migration 0002) qui autorise la réception, et
 * c'est la raison pour laquelle cet écran ne fonctionne QUE connecté (§7).
 * Utile surtout juste après le partage, onglet resté ouvert (§10).
 */
export function SuiviRealtime({
  challengeId,
  initial,
  type,
  destinataire,
}: {
  challengeId: string;
  initial: OwnerResponse[];
  type: ChicheType;
  destinataire?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [responses, setResponses] = useState(initial);
  const desc = descripteur(type);

  useEffect(() => {
    const channel = supabase
      .channel(`responses:${challengeId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "responses",
          filter: `challenge_id=eq.${challengeId}`,
        },
        (payload) => {
          const row = payload.new as ResponseRow;
          setResponses((prev) => [
            { name: row.display_name, answer: row.answer, created_at: row.created_at },
            ...prev,
          ]);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, challengeId]);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
        {desc.intituleResultats(responses, destinataire)}
      </h2>
      <ListeReponses responses={responses} vide={desc.messageVide(destinataire)} />
    </section>
  );
}
