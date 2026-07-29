/**
 * Construction du message, séparée de son envoi.
 *
 * Cette séparation est délibérée : la décision « qui prévenir, quoi dire, sur
 * quelle fenêtre » ne dépend pas du canal. Le §11.2 a été tranché en faveur du
 * seul push, mais si un repli mail devait être ajouté un jour, il réutiliserait
 * ce module tel quel au lieu de dupliquer la logique de digest.
 *
 * C'est aussi ce qui rend cette partie testable sans réseau.
 */
export type Digest = {
  owner_id: string;
  slug: string;
  title: string;
  nb_releves: number;
  nb_total: number;
  noms: string[];
  /**
   * Prénoms de ceux qui ont décliné (migration 0008). Optionnel à dessein :
   * la fonction se déploie indépendamment des migrations, et une version
   * déployée avant le `db push` recevrait des lignes sans ce champ.
   */
  noms_autres?: string[];
};

export type Message = {
  title: string;
  body: string;
  url: string;
};

/** « Marie, Paul et Sofia » — au-delà de trois, on résume. */
function listeDeNoms(noms: string[]): string {
  if (noms.length === 0) return "";
  if (noms.length === 1) return noms[0];
  if (noms.length <= 3) {
    return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
  }
  const reste = noms.length - 2;
  return `${noms.slice(0, 2).join(", ")} et ${reste} autres`;
}

export function construireMessage(digest: Digest): Message {
  const { nb_releves, nb_total, noms, title, slug } = digest;
  const autres = digest.noms_autres ?? [];

  const body =
    nb_releves === 0
      ? autres.length > 0
        ? `${listeDeNoms(autres)} ${autres.length === 1 ? "répond" : "répondent"} — une autre fois.`
        : // Repli tant que la migration 0008 n'est pas appliquée.
          nb_total === 1
          ? "Quelqu'un a répondu — une autre fois."
          : `${nb_total} personnes ont répondu — une autre fois.`
      : nb_releves === 1
        ? `${listeDeNoms(noms)} relève ton chiche !`
        : `${listeDeNoms(noms)} relèvent ton chiche !`;

  return {
    title,
    body,
    // Le clic ouvre le détail dans le shell : c'est la seule surface où la
    // session existe, et elle est dans le scope du service worker (§4).
    url: `/app/c/${slug}`,
  };
}
