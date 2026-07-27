import { ANSWER_YES, type OwnerResponse } from "@/lib/chiche";

import { PoisChiche } from "./PoisChiche";

/**
 * Liste des réponses vue par l'initiateur. Les « Chiche ! » d'abord : c'est
 * l'information qu'il cherche, les refus n'ont pas à occuper le haut de page.
 *
 * Les libellés qui dépendent du type de chiche vivent dans `lib/types-chiche`,
 * pas ici.
 */
export function ListeReponses({
  responses,
  vide,
}: {
  responses: OwnerResponse[];
  vide?: string;
}) {
  if (responses.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface px-4 py-10 text-center">
        <PoisChiche visage className="h-14 w-14 text-pois/50" />
        <p className="text-sm text-muted">
          {vide ?? "Partage le lien — les réponses arrivent ici en direct."}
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
          // L'apparition en cascade rend l'arrivée des réponses lisible : on
          // voit qui vient de relever plutôt qu'un bloc qui change d'un coup.
          style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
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
