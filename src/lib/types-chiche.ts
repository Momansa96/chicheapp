import {
  ANSWER_YES,
  type ChicheConfig,
  type ChicheType,
  type OwnerResponse,
  type PublicChiche,
} from "./chiche";

/**
 * Tout ce qui distingue un type de chiche d'un autre, en un seul endroit.
 *
 * Le §10 étape 6 demande de « préparer les types V2 » (sondage de créneaux,
 * chiche ouvert/viral). C'est ce que fait ce module : avant lui, la logique par
 * type vivait dans six fichiers — formulaire, page publique, liste de réponses,
 * image OG, balises, détail du dashboard — et ajouter un type imposait de tous
 * les rouvrir en espérant n'en oublier aucun.
 *
 * Ajouter un type V2 se réduit désormais à trois gestes :
 *   1. étendre le `check` de `challenges.type` par une migration ;
 *   2. ajouter la valeur à `ChicheType` et une entrée ici ;
 *   3. ne toucher aux composants que si le type demande une interaction
 *      vraiment nouvelle — un sondage de créneaux aura besoin de plus que deux
 *      boutons, alors qu'un « chiche ouvert » n'est qu'un jeu de libellés.
 *
 * Le modèle de données, lui, ne bouge pas : `answer` est du texte libre, il
 * accueille aussi bien « chiche » qu'un identifiant de créneau (§6).
 */
export type DescripteurType = {
  /** Libellé du sélecteur, à la création. */
  libelle: string;
  /** Exemple affiché dans le champ de question. */
  exemple: string;
  /** Le chiche s'adresse à une personne nommée : on demande son prénom. */
  nominatif: boolean;
  /** Afficher les réponses des autres au répondant (§7). */
  preuveSociale: boolean;
  /** Rafraîchir la page publique tant qu'elle reste ouverte. */
  polling: boolean;
  /** Description des balises OG — ce qu'on lit dans WhatsApp avant d'ouvrir. */
  accroche: (chiche: PublicChiche) => string;
  /** Pied de l'image OG. Plus court que l'accroche. */
  legendeApercu: (chiche: PublicChiche | null) => string;
  /** Titre du bloc de résultats, côté initiateur. */
  intituleResultats: (responses: OwnerResponse[], destinataire?: string) => string;
  /** État vide des résultats. */
  messageVide: (destinataire?: string) => string;
  /** Libellé du bouton de partage. */
  libellePartage: (destinataire?: string) => string;
};

/** Ordre d'affichage dans le sélecteur. Le groupe d'abord : coefficient viral (§10). */
export const ORDRE_TYPES: readonly ChicheType[] = ["group", "one_to_one"];

function nbRelevés(chiche: PublicChiche | null): number {
  return chiche?.responses.filter((r) => r.answer === ANSWER_YES).length ?? 0;
}

export const TYPES: Record<ChicheType, DescripteurType> = {
  group: {
    libelle: "À un groupe",
    exemple: "On se fait un ciné vendredi soir ?",
    nominatif: false,
    preuveSociale: true,
    polling: true,

    accroche: (chiche) => {
      const n = nbRelevés(chiche);
      if (n === 0) return "Réponds en un tap. Aucun compte, aucune appli.";
      if (n === 1) return "1 personne a déjà relevé. Et toi ?";
      return `${n} personnes ont déjà relevé. Et toi ?`;
    },

    legendeApercu: (chiche) => {
      const n = nbRelevés(chiche);
      if (n === 0) return "Réponds en un tap — aucun compte";
      if (n === 1) return "1 personne a déjà relevé";
      return `${n} personnes ont déjà relevé`;
    },

    intituleResultats: (responses) => {
      const n = responses.filter((r) => r.answer === ANSWER_YES).length;
      if (n === 0) return "Personne n'a encore relevé";
      if (n === 1) return "1 personne a relevé";
      return `${n} personnes ont relevé`;
    },

    messageVide: () => "Partage le lien — les réponses arrivent ici en direct.",
    libellePartage: () => "Partager le chiche",
  },

  one_to_one: {
    libelle: "À une personne",
    exemple: "Tu viens avec moi vendredi soir ?",
    nominatif: true,
    // Il n'y a personne d'autre à citer, et une liste vide dévaloriserait
    // la demande.
    preuveSociale: false,
    // Un 1-to-1 n'attend qu'une réponse : personne ne va répondre pendant
    // que le destinataire lit.
    polling: false,

    accroche: (chiche) => {
      const qui = destinataireDe(chiche.config);
      return qui ? `Un chiche rien que pour ${qui}.` : "Un chiche rien que pour toi.";
    },

    legendeApercu: (chiche) => {
      const qui = destinataireDe(chiche?.config);
      return qui ? `Pour ${qui}` : "Rien que pour toi";
    },

    intituleResultats: (responses, destinataire) => {
      const reponse = responses[0];
      if (!reponse) {
        return destinataire
          ? `En attente de la réponse de ${destinataire}`
          : "En attente de la réponse";
      }
      return reponse.answer === ANSWER_YES
        ? `${reponse.name} a relevé !`
        : `${reponse.name} préfère une autre fois`;
    },

    messageVide: (destinataire) =>
      destinataire
        ? `Envoie le lien à ${destinataire} — sa réponse s'affichera ici.`
        : "Envoie le lien — la réponse s'affichera ici.",

    libellePartage: (destinataire) =>
      destinataire ? `Envoyer à ${destinataire}` : "Partager le chiche",
  },
};

/** Descripteur d'un type, avec repli sur « groupe » si la valeur est inconnue. */
export function descripteur(type: ChicheType): DescripteurType {
  return TYPES[type] ?? TYPES.group;
}

/** Prénom du destinataire, normalisé — chaîne vide et espaces valent « absent ». */
export function destinataireDe(config?: ChicheConfig | null): string | undefined {
  return config?.destinataire?.trim() || undefined;
}

/** Emoji choisi à la création, avec le pois chiche par défaut. */
export function emojiDe(config?: ChicheConfig | null): string {
  return typeof config?.emoji === "string" && config.emoji ? config.emoji : "🫘";
}
