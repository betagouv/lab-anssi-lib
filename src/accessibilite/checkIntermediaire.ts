import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, Page } from '@playwright/test';
import { messageDErreur, problemesDAccessibiliteDeLaPage } from './analyse';
import { ConfigurationAccessibilite } from './configuration';

export const captureDEcran = async (configuration: ConfigurationAccessibilite, page: Page, nomImage: string) => {
  const { dossierCaptures } = configuration;
  if (!dossierCaptures) throw new Error("La configuration d'accessibilité n'a pas de dossier de captures.");

  mkdirSync(dossierCaptures, { recursive: true });
  await page.screenshot({ path: join(dossierCaptures, nomImage) });
};

/** Analyse les étapes successives d'un parcours, sans interrompre le test au premier problème. */
export class CheckIntermediaire {
  private etape = 1;

  constructor(
    private readonly configuration: ConfigurationAccessibilite,
    private readonly nom: string
  ) {}

  async valideEtape(page: Page) {
    const problemes = await problemesDAccessibiliteDeLaPage(this.configuration, page);
    await captureDEcran(this.configuration, page, `${this.nom}-${this.etape}.png`);

    expect.soft(problemes.length, `${this.nom}-${this.etape}: \n${messageDErreur(problemes)}`).toBe(0);
    this.etape += 1;
  }
}
