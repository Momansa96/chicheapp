import type { Metadata } from "next";
import Link from "next/link";

import { ActiverNotifications } from "@/components/ActiverNotifications";
import { InstallerApp } from "@/components/InstallerApp";
import { PoisChiche } from "@/components/PoisChiche";
import { ANSWER_YES, type ChicheConfig, type ChicheStatus } from "@/lib/chiche";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes chiches",
  robots: { index: false, follow: false },
};

type ChicheRow = {
  slug: string;
  title: string;
  config: ChicheConfig | null;
  status: ChicheStatus;
  created_at: string;
  responses: { answer: string }[];
};

const dateCourte = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
});

export default async function MesChiches() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return <AucuneSession />;

  // RLS fait le filtrage : « owner reads own challenges » restreint déjà à
  // owner_id = auth.uid(), inutile de le répéter ici.
  const { data } = await supabase
    .from("challenges")
    .select("slug, title, config, status, created_at, responses(answer)")
    .order("created_at", { ascending: false });

  const chiches = (data ?? []) as ChicheRow[];

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-8">
      <h1 className="text-2xl font-bold">Mes chiches</h1>

      {/* L'installation puis les notifications se proposent une fois la valeur
          livrée, jamais sur le premier écran — et le prompt Android exige de
          toute façon d'être dans le scope du manifest, donc ici (§8 étape 6,
          §9). */}
      {chiches.length > 0 && (
        <>
          <InstallerApp />
          <ActiverNotifications />
        </>
      )}

      {user.is_anonymous && chiches.length > 0 && (
        <Link
          href="/app/compte"
          className="rounded-2xl border border-pois bg-surface px-4 py-3 text-sm"
        >
          <strong className="font-semibold">Tes chiches ne vivent que dans ce navigateur.</strong>{" "}
          <span className="text-muted">
            Crée ton compte pour les retrouver partout, même après avoir installé
            l&apos;app.
          </span>
        </Link>
      )}

      {chiches.length === 0 ? (
        <AucunChiche />
      ) : (
        <ul className="flex flex-col gap-3">
          {chiches.map((chiche) => {
            const relevés = chiche.responses.filter(
              (r) => r.answer === ANSWER_YES,
            ).length;

            return (
              <li key={chiche.slug}>
                <Link
                  href={`/app/c/${chiche.slug}`}
                  className="flex items-center gap-4 rounded-2xl bg-surface px-4 py-4 transition hover:border-pois"
                >
                  <span className="text-2xl" role="img" aria-hidden="true">
                    {chiche.config?.emoji ?? "🫘"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{chiche.title}</span>
                    <span className="text-xs text-muted">
                      {chiche.config?.destinataire
                        ? `Pour ${chiche.config.destinataire} · `
                        : ""}
                      {dateCourte.format(new Date(chiche.created_at))}
                      {chiche.status === "closed" && " · clos"}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-pois-fort">
                    {relevés}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Link
        href="/app/compte"
        className="text-center text-sm text-muted underline-offset-4 hover:underline"
      >
        {user.is_anonymous ? "Créer mon compte" : "Mon compte"}
      </Link>
    </main>
  );
}

function AucunChiche() {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-surface px-4 py-12 text-center">
      <PoisChiche visage className="h-16 w-16 text-pois/50" />
      <p className="text-sm text-muted">Tu n&apos;as pas encore lancé de chiche.</p>
      <Link
        href="/"
        className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background"
      >
        Lance ton premier chiche
      </Link>
    </div>
  );
}

/**
 * Aucun utilisateur du tout : typiquement la PWA fraîchement installée sur iOS,
 * dont le stockage est séparé de Safari (§9). Les chiches déjà lancés ne sont
 * pas perdus — ils se retrouvent par le lien de résultats, ou en se connectant.
 */
function AucuneSession() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-12 text-center">
      <PoisChiche visage className="h-20 w-20 text-pois/50" />
      <h1 className="text-xl font-bold">Rien à afficher ici</h1>
      <p className="text-sm text-muted">
        Lance un chiche, ou connecte-toi pour retrouver ceux que tu as déjà lancés.
      </p>
      <div className="mt-2 flex flex-col gap-3">
        <Link
          href="/"
          className="rounded-full bg-pois-fort px-6 py-3 font-semibold text-background"
        >
          Lance un chiche
        </Link>
        <Link
          href="/app/compte"
          className="rounded-full border border-pois-fort px-6 py-3 font-semibold text-pois-fort"
        >
          Me connecter
        </Link>
      </div>
    </main>
  );
}
