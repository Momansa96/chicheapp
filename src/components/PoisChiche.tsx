/**
 * La mascotte (§2). Forme ronde et beige : lisible à 60 px, sert aux états
 * vides et à l'animation de confirmation.
 */
export function PoisChiche({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M32 5c-3.7 0-6.3 2.3-7.9 4.9C13.3 12.7 5.5 22.2 5.5 33.5 5.5 46.9 17.4 58 32 58s26.5-11.1 26.5-24.5c0-11.3-7.8-20.8-18.6-23.6C38.3 7.3 35.7 5 32 5z"
        fill="currentColor"
      />
    </svg>
  );
}
