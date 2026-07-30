const dateCourte = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
});

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

/**
 * Ancienneté d'une activité, telle qu'elle s'affiche sur une ligne du tableau
 * de bord.
 *
 * Relatif tant que c'est récent, absolu au-delà d'une semaine : « il y a 2 h »
 * dit qu'il vient de se passer quelque chose, ce qu'une date ne dit pas, mais
 * « il y a 43 j » ne veut plus rien dire et « 12 juin » se situe tout seul.
 *
 * `maintenant` est un paramètre et non `Date.now()` : la fonction est appelée
 * au rendu serveur, et l'expliciter la rend vérifiable sans horloge.
 */
export function ancienneté(instant: number, maintenant: number): string {
  const ecart = maintenant - instant;

  if (ecart < MINUTE) return "à l'instant";
  if (ecart < HEURE) return `il y a ${Math.floor(ecart / MINUTE)} min`;
  if (ecart < JOUR) return `il y a ${Math.floor(ecart / HEURE)} h`;
  if (ecart < 7 * JOUR) {
    const jours = Math.floor(ecart / JOUR);
    return jours === 1 ? "hier" : `il y a ${jours} j`;
  }

  return dateCourte.format(new Date(instant));
}

/**
 * « Marie, Paul et Sofia sont chauds » — la preuve sociale du §7.
 * Au-delà de six prénoms la liste devient illisible sur mobile, on résume.
 */
export function listeDeNoms(noms: string[], max = 6): string {
  if (noms.length === 0) return "";
  if (noms.length === 1) return noms[0];

  if (noms.length > max) {
    const reste = noms.length - max;
    return `${noms.slice(0, max).join(", ")} et ${reste} autre${reste > 1 ? "s" : ""}`;
  }

  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}
