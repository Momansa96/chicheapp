import { ANSWER_YES, type OwnerResponse } from "@/lib/chiche";

import { PoisChiche } from "./PoisChiche";

/**
 * Liste des réponses vue par l'initiateur. Les « Chiche ! » d'abord : c'est
 * l'information qu'il cherche, les refus n'ont pas à occuper le haut de page.
 */
export function ListeReponses({ responses }: { responses: OwnerResponse[] }) {
  if (responses.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface px-4 py-10 text-center">
        <PoisChiche className="h-12 w-12 text-border" />
        <p className="text-sm text-muted">
          Partage le lien — les réponses arrivent ici en direct.
        </p>
      </div>
    );
  }

  const chauds = responses.filter((r) => r.answer === ANSWER_YES);
  const plusTard = responses.filter((r) => r.answer !== ANSWER_YES);

  return (
    <ul className="flex flex-col gap-2">
      {chauds.map((r, i) => (
        <li
          key={`oui-${r.created_at}-${i}`}
          className="animate-pois-rise flex items-center justify-between rounded-2xl bg-surface px-4 py-3"
        >
          <span className="font-medium">{r.name}</span>
          <span className="text-sm font-semibold text-pois-fort">Chiche&nbsp;!</span>
        </li>
      ))}
      {plusTard.map((r, i) => (
        <li
          key={`non-${r.created_at}-${i}`}
          className="flex items-center justify-between rounded-2xl px-4 py-3 opacity-60"
        >
          <span>{r.name}</span>
          <span className="text-sm text-muted">Une autre fois</span>
        </li>
      ))}
    </ul>
  );
}

/** Intitulé du compteur — mutualisé entre l'écran token et le dashboard. */
export function compteurRelevés(responses: OwnerResponse[]): string {
  const n = responses.filter((r) => r.answer === ANSWER_YES).length;
  if (n === 0) return "Personne n'a encore relevé";
  if (n === 1) return "1 personne a relevé";
  return `${n} personnes ont relevé`;
}
