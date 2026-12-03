import { join } from 'node:path';

export type ConfigurationAccessibilite = {
  /** Nom du produit, affiché dans le titre du rapport. */
  nomProduit: string;
  /** Dossier où sont écrits les violations brutes et le rapport Markdown. */
  dossierRapport: string;
  /** Dossier des captures d'écran des étapes intermédiaires. */
  dossierCaptures?: string;
  /** Sélecteurs CSS exclus de l'analyse axe (ex. composants tiers). */
  exclusions?: string[];
};

export const fichierViolations = ({ dossierRapport }: ConfigurationAccessibilite) =>
  join(dossierRapport, 'violations.jsonl');

export const fichierRapport = ({ dossierRapport }: ConfigurationAccessibilite) =>
  join(dossierRapport, 'rapport-accessibilite.md');
