"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import {
  estInstalleeServeur,
  lireEstInstallee,
  lirePlateforme,
  nePasSAbonner,
  plateformeServeur,
  sAbonnerAffichage,
} from "@/lib/plateforme";

import { PoisChiche } from "./PoisChiche";

type EvenementInstall = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * Offre d'installation contextuelle (§9, §10 étape 3).
 *
 * Deux chemins à coder, comme prévu par le plan :
 *  - Android : `beforeinstallprompt` est capté puis rejoué sur un vrai geste
 *    utilisateur ;
 *  - iOS : cet événement n'existe pas, il n'y a aucun moyen de déclencher
 *    l'installation par code. Reste un écran d'instructions maison.
 *
 * Ce composant ne doit être monté QUE sous `/app`. Ailleurs, le manifest n'est
 * pas lié (son `scope` vaut `/app`), donc Chrome ne considère pas la page
 * installable et `beforeinstallprompt` ne se déclenche jamais. Sur iOS, ce
 * serait pire : « Sur l'écran d'accueil » depuis `/r/[slug]` épinglerait une
 * URL contenant le `owner_token`.
 */
export function InstallerApp() {
  const plateforme = useSyncExternalStore(
    nePasSAbonner,
    lirePlateforme,
    plateformeServeur,
  );
  const estInstallee = useSyncExternalStore(
    sAbonnerAffichage,
    lireEstInstallee,
    estInstalleeServeur,
  );

  const [invite, setInvite] = useState<EvenementInstall | null>(null);
  const [tutoIOS, setTutoIOS] = useState(false);

  useEffect(() => {
    const capter = (event: Event) => {
      // Sans preventDefault, Chrome affiche sa propre bannière au moment qui
      // l'arrange. On veut la proposer au bon moment du parcours (§8).
      event.preventDefault();
      setInvite(event as EvenementInstall);
    };
    window.addEventListener("beforeinstallprompt", capter);
    return () => window.removeEventListener("beforeinstallprompt", capter);
  }, []);

  // Déjà installée, ou pas encore hydraté : rien à proposer.
  if (estInstallee || plateforme === "inconnue") return null;
  if (plateforme !== "ios" && !invite) return null;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-pois bg-surface px-4 py-4">
      <div className="flex items-center gap-3">
        <PoisChiche className="h-8 w-8 shrink-0 text-chiche" />
        <p className="text-sm">
          <strong className="font-semibold">Installe Chiche</strong>{" "}
          <span className="text-muted">
            pour savoir dès que quelqu&apos;un relève.
          </span>
        </p>
      </div>

      {plateforme === "ios" ? (
        <>
          <button
            type="button"
            onClick={() => setTutoIOS((v) => !v)}
            className="rounded-full bg-pois-fort px-5 py-3 text-sm font-semibold text-background"
          >
            {tutoIOS ? "Masquer" : "Comment faire ?"}
          </button>
          {tutoIOS && (
            <ol className="animate-pois-rise flex list-inside list-decimal flex-col gap-2 rounded-xl bg-background px-4 py-3 text-sm text-muted">
              {/* « Depuis cet écran » n'est pas une précaution de style :
                  iOS enregistre l'URL courante, pas le `start_url` du
                  manifest. Ajoutée depuis la landing, l'app s'ouvrirait sur le
                  formulaire de création au lieu du tableau de bord. */}
              <li>
                <strong className="text-foreground">Depuis cet écran</strong>, appuie
                sur <strong className="text-foreground">Partager</strong> en bas de
                Safari
              </li>
              <li>
                Choisis{" "}
                <strong className="text-foreground">Sur l&apos;écran d&apos;accueil</strong>
              </li>
              <li>
                Valide avec <strong className="text-foreground">Ajouter</strong>
              </li>
              <li>
                Rouvre Chiche{" "}
                <strong className="text-foreground">par sa nouvelle icône</strong> — ce
                mode d&apos;emploi disparaîtra, et le bouton de notifications
                apparaîtra
              </li>
            </ol>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={async () => {
            if (!invite) return;
            await invite.prompt();
            await invite.userChoice;
            // L'invite n'est utilisable qu'une fois.
            setInvite(null);
          }}
          className="rounded-full bg-pois-fort px-5 py-3 text-sm font-semibold text-background"
        >
          Installer
        </button>
      )}
    </section>
  );
}
