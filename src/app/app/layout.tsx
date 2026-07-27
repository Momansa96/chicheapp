import Link from "next/link";

import { PoisChiche } from "@/components/PoisChiche";

/**
 * Shell de l'initiateur. C'est cette surface qui sera installée sur l'écran
 * d'accueil à l'Étape 3 (`start_url: "/app"`, `scope: "/app"`) — et la seule
 * que le service worker aura le droit d'intercepter (§4, §9).
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-md items-center justify-between px-5 py-4">
          <Link href="/app" className="flex items-center gap-2 font-bold">
            <PoisChiche className="h-6 w-6 text-pois" />
            Chiche
          </Link>
          <Link
            href="/"
            className="rounded-full bg-pois-fort px-4 py-2 text-sm font-semibold text-background"
          >
            Lancer un chiche
          </Link>
        </div>
      </header>
      {children}
    </div>
  );
}
