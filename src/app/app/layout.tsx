import type { Metadata, Viewport } from "next";
import Link from "next/link";

import { EnregistrerSW } from "@/components/EnregistrerSW";
import { PoisChiche } from "@/components/PoisChiche";

/**
 * Le manifest et le service worker sont déclarés ICI, dans le layout du shell,
 * et non dans le layout racine.
 *
 * Ce n'est pas un détail d'organisation : le `scope` du manifest vaut `/app`,
 * or un manifest ne s'applique qu'aux documents situés sous son scope. Le lier
 * depuis la landing ou depuis `/c/[slug]` produirait un manifest inerte — et
 * inviterait le répondant à installer une app dont il n'a aucun besoin, alors
 * que son coût de participation doit rester proche de zéro (§3).
 */
export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Chiche",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#f2e7d3",
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <EnregistrerSW />
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-md items-center justify-between px-5 py-4">
          <Link href="/app" className="flex items-center gap-2 font-bold">
            <PoisChiche className="h-6 w-6 text-chiche" />
            Chiche
          </Link>
          {/* `/app/lancer` et non `/` : la landing est hors du `scope` du
              manifest, et l'app installée en sortirait vers le navigateur —
              barre d'URL comprise — pour le geste central du produit. */}
          <Link
            href="/app/lancer"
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
