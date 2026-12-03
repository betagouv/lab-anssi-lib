import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { ConfigurationAccessibilite, fichierRapport, fichierViolations } from './configuration';

type VerificationAxe = {
  message: string;
};

type NoeudAxe = {
  html: string;
  any: VerificationAxe[];
  all: VerificationAxe[];
  none: VerificationAxe[];
};

type ResultatAxe = {
  id: string;
  description: string;
  help: string;
  helpUrl: string;
  impact?: string | null;
  nodes: NoeudAxe[];
};

export type EntreeViolations = {
  url: string;
  violations: ResultatAxe[];
  incomplete: ResultatAxe[];
};

type NoeudConcerne = {
  html: string;
  raisons: string[];
};

type OccurrenceParPage = {
  url: string;
  noeuds: NoeudConcerne[];
};

type ResultatAgrege = {
  id: string;
  description: string;
  help: string;
  helpUrl: string;
  impact: string;
  occurrences: OccurrenceParPage[];
};

const ORDRE_IMPACT: Record<string, number> = {
  critical: 0,
  serious: 1,
  moderate: 2,
  minor: 3,
};

const EMOJI_IMPACT: Record<string, string> = {
  critical: '🔴',
  serious: '🟠',
  moderate: '🟡',
  minor: '🔵',
};

const LIBELLE_IMPACT: Record<string, string> = {
  critical: 'critique',
  serious: 'sérieux',
  moderate: 'modéré',
  minor: 'mineur',
};

const lisViolations = (fichier: string): EntreeViolations[] => {
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((ligne) => JSON.parse(ligne) as EntreeViolations);
};

const raisonsDuNoeud = ({ any, all, none }: NoeudAxe): string[] => [
  ...new Set([...any, ...all, ...none].map(({ message }) => message)),
];

const agrege = (
  entrees: EntreeViolations[],
  resultatsDeLEntree: (entree: EntreeViolations) => ResultatAxe[]
): ResultatAgrege[] => {
  const parId = new Map<string, ResultatAgrege>();
  for (const entree of entrees) {
    for (const v of resultatsDeLEntree(entree)) {
      if (!parId.has(v.id)) {
        parId.set(v.id, {
          id: v.id,
          description: v.description,
          help: v.help,
          helpUrl: v.helpUrl,
          impact: v.impact ?? '',
          occurrences: [],
        });
      }
      parId.get(v.id)!.occurrences.push({
        url: entree.url,
        noeuds: v.nodes.map((n) => ({ html: n.html, raisons: raisonsDuNoeud(n) })),
      });
    }
  }
  return [...parId.values()].sort((a, b) => (ORDRE_IMPACT[a.impact] ?? 99) - (ORDRE_IMPACT[b.impact] ?? 99));
};

const blocHtml = (html: string) => `  \`\`\`html\n  ${html}\n  \`\`\``;

const blocHtmlAvecRaisons = ({ html, raisons }: NoeudConcerne) =>
  `${blocHtml(html)}\n${raisons.map((raison) => `  - ${raison}`).join('\n')}`;

const sectionsParRegle = (resultats: ResultatAgrege[], formateNoeud: (noeud: NoeudConcerne) => string) =>
  resultats
    .map((v) => {
      const emoji = EMOJI_IMPACT[v.impact] ?? '';
      const pages = v.occurrences
        .map(({ url, noeuds }) => `- \`${url}\`\n${noeuds.map(formateNoeud).join('\n')}`)
        .join('\n');

      return `### ${emoji} \`${v.id}\` — ${v.help}

> ${v.description}

[Documentation](${v.helpUrl})

**Pages concernées (${v.occurrences.length}) :**

${pages}`;
    })
    .join('\n\n---\n\n');

const nombreDeNoeuds = (resultats: ResultatAgrege[]) =>
  resultats.flatMap(({ occurrences }) => occurrences).reduce((total, { noeuds }) => total + noeuds.length, 0);

export const genereMarkdown = (entrees: EntreeViolations[], nomProduit: string, date: string): string => {
  const violations = agrege(entrees, (entree) => entree.violations);
  const aVerifier = agrege(entrees, (entree) => entree.incomplete);

  const lignesSommaire = Object.keys(ORDRE_IMPACT)
    .map((impact) => ({ impact, regles: violations.filter((v) => v.impact === impact) }))
    .filter(({ regles }) => regles.length > 0)
    .map(({ impact, regles }) => {
      const nombreDePages = regles.reduce((total, { occurrences }) => total + occurrences.length, 0);
      return `| ${EMOJI_IMPACT[impact]} ${LIBELLE_IMPACT[impact]} | ${regles.length} | ${nombreDePages} | ${nombreDeNoeuds(regles)} |`;
    });

  const sommaire =
    lignesSommaire.length > 0
      ? `| Sévérité | Nombre de règles non respectées | Nombre de pages impactées | Nombre de nœuds concernés |\n|--------|--------|--------|--------|\n${lignesSommaire.join('\n')}`
      : 'Aucune violation détectée. ✅';

  const resumeAVerifier =
    aVerifier.length > 0
      ? `🔍 ${aVerifier.length} règle(s) qu'axe n'a pas pu trancher, sur ${nombreDeNoeuds(aVerifier)} nœud(s) : à vérifier manuellement.`
      : 'Aucun point à vérifier manuellement.';

  const sectionViolations =
    violations.length > 0
      ? `## Violations

${sectionsParRegle(violations, ({ html }) => blocHtml(html))}

`
      : '';

  const sectionAVerifier =
    aVerifier.length > 0
      ? `## À vérifier manuellement

Pour ces nœuds, axe n'a pas pu conclure automatiquement (résultats \`incomplete\`). Ce ne sont pas forcément des erreurs.

${sectionsParRegle(aVerifier, blocHtmlAvecRaisons)}
`
      : '';

  return `# Rapport d'accessibilité — ${nomProduit}

Généré le ${date}

## Résumé

${sommaire}

${resumeAVerifier}

${sectionViolations}${sectionAVerifier}`;
};

/** À appeler dans le `globalSetup` Playwright : repart d'un rapport vide. */
export const reinitialiseRapport = (configuration: ConfigurationAccessibilite) => {
  rmSync(fichierViolations(configuration), { force: true });
};

/** À appeler dans le `globalTeardown` Playwright : agrège les analyses de toutes les pages dans un rapport Markdown. */
export const genereRapport = (configuration: ConfigurationAccessibilite) => {
  const entrees = lisViolations(fichierViolations(configuration));
  const date = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

  mkdirSync(configuration.dossierRapport, { recursive: true });
  writeFileSync(fichierRapport(configuration), genereMarkdown(entrees, configuration.nomProduit, date));
};
