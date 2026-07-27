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
