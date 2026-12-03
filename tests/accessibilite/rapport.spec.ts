import { describe, it } from 'node:test';
import assert from 'assert';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EntreeViolations, genereMarkdown, genereRapport, reinitialiseRapport } from '../../src/accessibilite/rapport';

const resultat = (id: string, impact: string, html: string, message = 'Raison') => ({
  id,
  description: `Description de ${id}`,
  help: `Aide pour ${id}`,
  helpUrl: `https://dequeuniversity.com/rules/axe/${id}`,
  impact,
  nodes: [{ html, any: [{ message }], all: [], none: [] }],
});

const entree = (
  url: string,
  violations = [] as ReturnType<typeof resultat>[],
  incomplete = [] as typeof violations
) => ({
  url,
  violations,
  incomplete,
});

describe('Le rapport d’accessibilité', () => {
  it('porte le nom du produit et la date de génération', () => {
    const markdown = genereMarkdown([], 'MesServicesCyber', '3 décembre 2026 à 10:43');

    assert.match(markdown, /^# Rapport d'accessibilité — MesServicesCyber\n\nGénéré le 3 décembre 2026 à 10:43/);
  });

  it('indique l’absence de violation quand aucune page n’en a', () => {
    const markdown = genereMarkdown([entree('/a')], 'Produit', 'date');

    assert.ok(markdown.includes('Aucune violation détectée. ✅'));
    assert.ok(markdown.includes('Aucun point à vérifier manuellement.'));
    assert.ok(!markdown.includes('## Violations'));
  });

  it('regroupe une même règle rencontrée sur plusieurs pages', () => {
    const entrees: EntreeViolations[] = [
      entree('/a', [resultat('button-name', 'critical', '<button></button>')]),
      entree('/b', [resultat('button-name', 'critical', '<button class="x"></button>')]),
    ];

    const markdown = genereMarkdown(entrees, 'Produit', 'date');

    assert.ok(markdown.includes('| 🔴 critique | 1 | 2 | 2 |'));
    assert.equal(markdown.match(/### 🔴 `button-name`/g)?.length, 1);
    assert.ok(markdown.includes('**Pages concernées (2) :**'));
  });

  it('classe les règles de la plus grave à la moins grave', () => {
    const entrees: EntreeViolations[] = [
      entree('/a', [resultat('region', 'moderate', '<div></div>'), resultat('button-name', 'critical', '<button>')]),
    ];

    const markdown = genereMarkdown(entrees, 'Produit', 'date');

    assert.ok(markdown.indexOf('`button-name`') < markdown.indexOf('`region`'));
  });

  it('liste à part, avec leurs raisons, les points qu’axe n’a pas pu trancher', () => {
    const entrees: EntreeViolations[] = [
      entree('/a', [], [resultat('color-contrast', 'serious', '<p>texte</p>', 'Arrière-plan indéterminé')]),
    ];

    const markdown = genereMarkdown(entrees, 'Produit', 'date');

    assert.ok(markdown.includes("🔍 1 règle(s) qu'axe n'a pas pu trancher, sur 1 nœud(s)"));
    assert.ok(markdown.includes('## À vérifier manuellement'));
    assert.ok(markdown.includes('  - Arrière-plan indéterminé'));
  });

  it('est généré depuis les violations écrites pendant les tests, puis réinitialisé', () => {
    const dossierRapport = mkdtempSync(join(tmpdir(), 'rapport-accessibilite-'));
    const configuration = { nomProduit: 'Produit', dossierRapport };
    const fichierViolations = join(dossierRapport, 'violations.jsonl');
    writeFileSync(
      fichierViolations,
      `${JSON.stringify(entree('/a', [resultat('button-name', 'critical', '<button>')]))}\n`
    );

    genereRapport(configuration);
    reinitialiseRapport(configuration);

    const rapport = readFileSync(join(dossierRapport, 'rapport-accessibilite.md'), 'utf-8');
    assert.ok(rapport.includes('### 🔴 `button-name`'));
    assert.ok(!existsSync(fichierViolations));
  });
});
