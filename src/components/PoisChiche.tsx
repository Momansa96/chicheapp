/**
 * La mascotte (§2). Un pois chiche qui fait un clin d'œil.
 *
 * Le volume est obtenu sans dégradé ni filtre, par trois calques plats : un
 * croissant sombre en bas, un liseré clair en haut à gauche, et quelques
 * mouchetures. C'est un choix, pas une limitation — un `<linearGradient>` exige
 * un `id`, et deux mascottes sur la même page se voleraient leur définition dès
 * que la première serait démontée (l'écran de confirmation apparaît et
 * disparaît). Sans `id`, le composant reste aussi une fonction pure, rendable
 * côté serveur.
 *
 * Le bord extérieur des deux croissants reprend **littéralement** des segments
 * du contour du corps. C'est ce qui les empêche de déborder sans découpe : les
 * modifier sans reprendre le tracé du corps ferait dépasser l'ombre.
 *
 * Le visage est creusé dans la couleur du fond, jamais dans une teinte fixe :
 * en sombre le corps s'éclaircit, et un visage crème y disparaîtrait.
 */
export function PoisChiche({
  className = "",
  visage = true,
}: {
  className?: string;
  /** À couper pour une silhouette nue — le sillon prend alors le relais. */
  visage?: boolean;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M36.4 4.1c-3-1-6.1.3-8.1 3.2C15.4 10.3 5.6 20.9 5.6 33.6 5.6 47.2 17.3 58.7 31.9 58.7c15.1 0 27.1-11.3 27.1-25.4 0-11.2-7.5-20.7-18.1-24.1-.6-2.7-2.1-4.4-4.5-5.1z"
        fill="currentColor"
      />
      <path
        d="M5.6 33.6C5.6 47.2 17.3 58.7 31.9 58.7 47 58.7 59 47.4 59 33.3 58.2 47 46.6 56.2 31.9 56.2 17.2 56.2 6.4 47 5.6 33.6z"
        fill="#000"
        fillOpacity=".12"
      />
      <path
        d="M28.3 7.3C15.4 10.3 5.6 20.9 5.6 33.6c3.6-10.9 10.6-18.4 21-22.6z"
        fill="#fff"
        fillOpacity=".34"
      />
      <g fill="#000" fillOpacity=".06">
        <circle cx="19.5" cy="26" r="1.6" />
        <circle cx="46" cy="24" r="1.3" />
        <circle cx="42" cy="46" r="1.5" />
      </g>

      {visage ? (
        <g className="fill-background stroke-background">
          <circle cx="24.4" cy="31.4" r="3.1" />
          {/* L'œil droit est un arc remontant : c'est tout le clin d'œil. */}
          <path
            d="M35.4 32.6c1.8-2.9 6.3-2.9 8.1 0"
            fill="none"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M25.2 40.2c3.4 4.8 11.1 4.8 14.5-.9"
            fill="none"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <path
          d="M38.2 11.4C44 15.9 47.9 22 48.9 29.3"
          fill="none"
          stroke="#000"
          strokeOpacity=".1"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
