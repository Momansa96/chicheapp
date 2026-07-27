/**
 * La mascotte (§2). Forme ronde et beige : lisible à 60 px, elle remplit
 * naturellement une icône circulaire d'écran d'accueil.
 *
 * `visage` la rend sympathique plutôt que décorative — réservé aux états vides,
 * où c'est elle qui porte le ton (§10 étape 6). Ailleurs, la forme nue suffit
 * et reste lisible en très petit.
 */
export function PoisChiche({
  className = "",
  visage = false,
}: {
  className?: string;
  visage?: boolean;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M32 5c-3.7 0-6.3 2.3-7.9 4.9C13.3 12.7 5.5 22.2 5.5 33.5 5.5 46.9 17.4 58 32 58s26.5-11.1 26.5-24.5c0-11.3-7.8-20.8-18.6-23.6C38.3 7.3 35.7 5 32 5z"
        fill="currentColor"
      />
      {visage && (
        <g className="fill-background">
          <circle cx="24" cy="31" r="2.6" />
          <circle cx="40" cy="31" r="2.6" />
          <path
            d="M25.5 40.5c1.9 2.2 4.2 3.3 6.5 3.3s4.6-1.1 6.5-3.3"
            fill="none"
            strokeWidth="2.6"
            strokeLinecap="round"
            className="stroke-background"
          />
        </g>
      )}
    </svg>
  );
}
