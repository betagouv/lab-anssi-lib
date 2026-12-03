import { appendFileSync, mkdirSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';
import { ConfigurationAccessibilite, fichierViolations } from './configuration';

type ResultatsAxe = Awaited<ReturnType<AxeBuilder['analyze']>>;

export type ProblemeAccessibilite = {
  id: string;
  description: string;
  noeuds: string[];
  niveau: 'sérieux' | 'critique';
};

const alimenteRapportFinal = (configuration: ConfigurationAccessibilite, url: string, analyse: ResultatsAxe) => {
  mkdirSync(configuration.dossierRapport, { recursive: true });
  appendFileSync(
    fichierViolations(configuration),
    `${JSON.stringify({ url, violations: analyse.violations, incomplete: analyse.incomplete })}\n`
  );
};

const construisResultat = (analyse: ResultatsAxe): ProblemeAccessibilite[] =>
  analyse.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(({ id, description, nodes, impact }) => ({
      id,
      description,
      noeuds: nodes.map((n) => n.html),
      niveau: impact === 'critical' ? 'critique' : 'sérieux',
    }));

export const messageDErreur = (problemes: ProblemeAccessibilite[]) =>
  `${JSON.stringify(problemes, null, 2)}\n n'est pas vide.`;

const verifieQueLaPageNEstPasUneErreur = async (page: Page) => {
  const statutHttp = await page.evaluate(
    () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.responseStatus ?? 0
  );
  expect(
    statutHttp,
    `La page ${page.url()} a répondu ${statutHttp} : on analyserait une page d'erreur au lieu de la page attendue.`
  ).toBeLessThan(400);
};

// Une animation peut démarrer après le chargement (ex. fondu d'une page une fois son composant chargé) :
// on exige une fenêtre continue sans animation, pas un simple instant.
// Les animations en boucle infinie (ex. curseur clignotant) ne s'arrêtent jamais : on les ignore.
const DUREE_SANS_ANIMATION_EN_MS = 300;

type FenetreAvecImmobilite = Window & { debutImmobilite?: number };

export const attendsQueLaPageSoitImmobile = async (page: Page) => {
  await page.evaluate(() => {
    delete (window as FenetreAvecImmobilite).debutImmobilite;
  });
  await page.waitForFunction(
    (dureeSansAnimation) => {
      const fenetre = window as FenetreAvecImmobilite;
      const maintenant = performance.now();
      const animationEnCours = document
        .getAnimations()
        .some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
      if (animationEnCours) {
        delete fenetre.debutImmobilite;
        return false;
      }
      fenetre.debutImmobilite ??= maintenant;
      return maintenant - fenetre.debutImmobilite >= dureeSansAnimation;
    },
    DUREE_SANS_ANIMATION_EN_MS,
    { polling: 'raf' }
  );
};

export const problemesDAccessibiliteDeLaPage = async (
  configuration: ConfigurationAccessibilite,
  page: Page
): Promise<ProblemeAccessibilite[]> => {
  await verifieQueLaPageNEstPasUneErreur(page);

  await attendsQueLaPageSoitImmobile(page);

  const analyse = await (configuration.exclusions ?? [])
    .reduce((constructeur, selecteur) => constructeur.exclude(selecteur), new AxeBuilder({ page }))
    .analyze();

  alimenteRapportFinal(configuration, page.url(), analyse);

  return construisResultat(analyse);
};
