import { duree } from "@/lib/format";
import { part, type Stats } from "@/lib/stats";

/**
 * Rendu du tableau de bord de fondateur (plan-stats.md).
 *
 * Composant serveur : rien n'y est interactif, et les chiffres arrivent déjà
 * calculés par `stats_globales()`. Pas de librairie de graphes non plus — dix
 * chiffres et trois répartitions se dessinent avec des `div` de largeur
 * proportionnelle, et une dépendance de plus se paierait sur chaque chargement
 * du shell installé.
 */

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

const dateSemaine = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

export function TableauStats({ stats }: { stats: Stats }) {
  const derniere = stats.semaines[0];
  const precedente = stats.semaines[1];

  const tauxAcceptation = part(stats.acceptation.releves, stats.acceptation.total);
  const tauxSansReponse = part(stats.volume.sans_reponse, stats.volume.chiches);
  const tauxBoucle = part(stats.boucle.ouverts, stats.boucle.avec_reponse);

  return (
    <div className="flex flex-col gap-8">
      {/* Les trois chiffres qui disent si le produit vit. Tout le reste est du
          détail : si personne d'autre que le fondateur ne lance de chiche, la
          répartition par jour de la semaine n'a rien à expliquer. */}
      <Section titre="Cette semaine">
        {derniere ? (
          <div className="grid grid-cols-3 gap-3">
            <Chiffre
              valeur={String(derniere.initiateurs)}
              libelle="initiateurs"
              detail={`${derniere.chiches} chiche${derniere.chiches > 1 ? "s" : ""}`}
              evolution={precedente && derniere.initiateurs - precedente.initiateurs}
            />
            <Chiffre
              valeur={pourcent(part(derniere.avec_reponse, derniere.chiches))}
              libelle="ont une réponse"
              detail={`${derniere.avec_reponse} / ${derniere.chiches}`}
            />
            <Chiffre
              valeur={duree(derniere.median_premiere)}
              libelle="1ʳᵉ réponse"
              detail="médiane"
            />
          </div>
        ) : (
          <Vide>Aucun chiche lancé ces douze dernières semaines.</Vide>
        )}
      </Section>

      <Section titre="Douze semaines">
        {stats.semaines.length > 0 ? (
          <Tableau
            entetes={["semaine", "chiches", "init.", "≥ 1 rép.", "1ʳᵉ rép."]}
            lignes={stats.semaines.map((s) => [
              dateSemaine.format(new Date(s.semaine)),
              String(s.chiches),
              String(s.initiateurs),
              pourcent(part(s.avec_reponse, s.chiches)),
              duree(s.median_premiere),
            ])}
          />
        ) : (
          <Vide>Rien à afficher.</Vide>
        )}
      </Section>

      {/* La promesse du produit, rendue mesurable. À afficher toujours avec le
          pourcentage de chiches restés sans réponse : « 80 % répondent en moins
          de 3 min » ne porte que sur ceux qui ont reçu une réponse, et sans ce
          voisin la ligne est du biais du survivant présenté comme un succès. */}
      <Section titre="Rapidité de décision">
        <div className="grid grid-cols-3 gap-3">
          {[1, 3, 5].map((rang) => {
            const d = stats.delais.find((x) => x.rang === rang);
            return (
              <Chiffre
                key={rang}
                valeur={duree(d?.secondes ?? null)}
                libelle={rang === 1 ? "1ʳᵉ réponse" : `${rang}ᵉ réponse`}
                detail={d ? `${d.chiches} chiche${d.chiches > 1 ? "s" : ""}` : "aucun"}
              />
            );
          })}
        </div>
        <p className="text-xs text-muted">
          Médianes, et seulement sur les chiches qui sont allés jusque-là.{" "}
          {tauxSansReponse !== null && (
            <>
              <strong className="font-semibold text-foreground">
                {tauxSansReponse} %
              </strong>{" "}
              des chiches n&apos;ont jamais reçu la moindre réponse.
            </>
          )}
        </p>
      </Section>

      <Section titre="Volume">
        <div className="grid grid-cols-2 gap-3">
          <Chiffre
            valeur={String(stats.volume.chiches)}
            libelle="chiches"
            detail={`${stats.volume.sans_reponse} sans réponse`}
          />
          <Chiffre
            valeur={String(stats.volume.reponses)}
            libelle="réponses"
            detail={`${stats.volume.moyenne_par_chiche} en moyenne, ${
              stats.volume.mediane_par_chiche ?? 0
            } en médiane`}
          />
          <Chiffre
            valeur={pourcent(tauxAcceptation)}
            libelle="de « Chiche ! »"
            detail={`${stats.acceptation.releves} relevés, ${stats.acceptation.autres} « une autre fois »`}
          />
          <Chiffre
            valeur={pourcent(tauxBoucle)}
            libelle="résultats lus dans l'app"
            detail={`${stats.boucle.ouverts} / ${stats.boucle.avec_reponse} chiches avec réponse`}
          />
        </div>
        {/* Le libellé dit « dans l'app » et pas « ouverts » tout court, parce
            que la mesure ne peut pas dire mieux : `seen_at` n'est écrit que par
            `MarquerVu`, qui ne vit que sur `/app/c/[slug]`. Or une création
            lancée depuis la landing atterrit sur `/r/[slug]?t=…`, hors session
            et sans service worker — cet écran ne peut rien écrire. Sans cette
            note, un plancher se lirait comme une mesure, et une boucle de
            notification en bonne santé passerait pour cassée. */}
        <p className="text-xs text-muted">
          Un plancher, pas une mesure : seul l&apos;écran de détail de
          l&apos;app enregistre la lecture. Les résultats consultés depuis le
          lien <code>/r/…</code> — celui où atterrit une création faite depuis la
          landing — ne sont pas comptés.
        </p>
      </Section>

      <Section titre="Réponses par jour">
        <Barres
          items={stats.reponses_par_jour.map((j) => ({
            cle: j.jour,
            libelle: dateSemaine.format(new Date(j.jour)),
            valeur: j.reponses,
          }))}
          vide="Aucune réponse ces quatorze derniers jours."
        />
      </Section>

      <Section titre="Par type">
        <Barres
          items={stats.types.map((t) => ({
            cle: t.type,
            libelle: t.type === "group" ? "à un groupe" : "à une personne",
            valeur: t.chiches,
            suffixe: `${t.moyenne_reponses} rép./chiche`,
          }))}
          vide="Aucun chiche."
        />
      </Section>

      <Section titre="Fin de vie">
        <Barres
          items={[
            { cle: "ouverts", libelle: "encore ouverts", valeur: stats.fin_de_vie.ouverts },
            { cle: "clos", libelle: "clos à la main", valeur: stats.fin_de_vie.clos },
            {
              cle: "expires-avec",
              libelle: "expirés, avec réponses",
              valeur: stats.fin_de_vie.expires_avec_reponses,
            },
            {
              cle: "expires-sans",
              libelle: "expirés, sans réponse",
              valeur: stats.fin_de_vie.expires_sans_reponse,
            },
          ]}
          vide="Aucun chiche."
        />
        {/* Le lecteur cherchera cette ligne : mieux vaut répondre avant qu'il
            conclue à un bug. */}
        <p className="text-xs text-muted">
          Les chiches supprimés n&apos;apparaissent pas : la suppression efface la
          ligne, il n&apos;en reste rien à compter.
        </p>
      </Section>

      {/* Heure locale, pas UTC : c'est toute la valeur de la section. */}
      <Section titre="Quand on lance">
        <Barres
          items={JOURS.map((nom, i) => ({
            cle: nom,
            libelle: nom,
            valeur:
              stats.creation_par_jour.find((j) => j.jour === i + 1)?.chiches ?? 0,
          }))}
          vide="Aucun chiche."
        />
        <Barres
          items={Array.from({ length: 24 }, (_, h) => ({
            cle: `h${h}`,
            libelle: `${h} h`,
            valeur: stats.creation_par_heure.find((x) => x.heure === h)?.chiches ?? 0,
          })).filter((x) => x.valeur > 0)}
          vide="Aucun chiche."
        />
        <p className="text-xs text-muted">Heures locales (Europe/Paris).</p>
      </Section>

      <p className="text-center text-xs text-muted">
        Calculé le {new Date(stats.genere_le).toLocaleString("fr-FR")}.
      </p>
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{titre}</h2>
      {children}
    </section>
  );
}

/**
 * Un chiffre et ce qu'il veut dire. `detail` n'est pas décoratif : un
 * pourcentage sans son dénominateur se lit de travers dès que le volume est
 * faible — « 100 % » sur deux chiches n'est pas une nouvelle.
 */
function Chiffre({
  valeur,
  libelle,
  detail,
  evolution,
}: {
  valeur: string;
  libelle: string;
  detail?: string;
  evolution?: number | false;
}) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl bg-surface px-4 py-3">
      <span className="text-2xl font-bold tabular-nums">{valeur}</span>
      <span className="text-xs font-medium">{libelle}</span>
      {detail && <span className="text-xs text-muted">{detail}</span>}
      {typeof evolution === "number" && evolution !== 0 && (
        <span className="text-xs text-muted">
          {evolution > 0 ? "+" : "−"}
          {Math.abs(evolution)} vs semaine précédente
        </span>
      )}
    </div>
  );
}

/**
 * La tendance sur douze semaines, en tableau et non en courbe : sur un écran de
 * téléphone, douze points valent moins que douze lignes lisibles, et une courbe
 * demanderait une librairie pour un gain nul.
 */
function Tableau({ entetes, lignes }: { entetes: string[]; lignes: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted">
            {entetes.map((e, i) => (
              <th
                key={e}
                scope="col"
                className={`px-3 py-2 font-medium ${i === 0 ? "text-left" : "text-right"}`}
              >
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne) => (
            <tr key={ligne[0]} className="border-t border-border">
              {ligne.map((cellule, i) => (
                <td
                  key={i}
                  className={`px-3 py-2 tabular-nums ${
                    i === 0 ? "text-left text-muted" : "text-right"
                  }`}
                >
                  {cellule}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Item = { cle: string; libelle: string; valeur: number; suffixe?: string };

/** Répartition en barres proportionnelles au maximum de la série. */
function Barres({ items, vide }: { items: Item[]; vide: string }) {
  const max = Math.max(...items.map((i) => i.valeur), 0);

  if (items.length === 0 || max === 0) return <Vide>{vide}</Vide>;

  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item) => (
        <li key={item.cle} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0 truncate text-xs text-muted">{item.libelle}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
            <span
              className="block h-full rounded-full bg-pois-fort"
              style={{ width: `${(item.valeur / max) * 100}%` }}
            />
          </span>
          <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums">
            {item.valeur}
          </span>
          {item.suffixe && (
            <span className="shrink-0 text-xs text-muted">{item.suffixe}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Vide({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl bg-surface px-4 py-6 text-center text-sm text-muted">
      {children}
    </p>
  );
}

/** Un pourcentage, ou un tiret quand le dénominateur est nul. */
function pourcent(valeur: number | null): string {
  return valeur === null ? "—" : `${valeur} %`;
}
