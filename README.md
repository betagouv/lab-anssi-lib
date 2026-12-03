# lab-anssi-lib

Une librairie de code mutualisé pour les produits du Lab. Innovation de l'ANSSI

## serveur

Un certain nombre de comportements standards sont intégrés dans `serveur/serveurLab`, en particulier
le filtrage IP (pour n'autoriser que les requêtes venant du waf) et le rate limit.

Pour l'utiliser, remplacez votre code de la forme :

```javascript
const app = express();
app.get('/', (req, res) => {
  res.json({});
});
```

Par un code de la forme :

```javascript
const app = creeServeurLab({
  reseau: {
    ipAutorisees: [ipWaf],
    trustProxy: 0,
    maxRequetesParMinute: 500,
  },
});
app.get('/', (req, res) => {
  res.json({});
});
```

La configuration serveur peut-être construite automatiquement à partir des variables d'environnement :

```javascript
const config = configurationServeurLabEnvironnement();
const app = creeServeurLab(config);
app.get('/', (req, res) => {
  res.json({});
});
```

Dans ce cas, vous devez positionner des variables d'environnement de la forme :

```bash
SERVEUR_TRUST_PROXY = # optionnel (0 par défaut) nombre de proxies en amont du service ou configuration plus fine de trust proxy, Cf.  https://expressjs.com/en/guide/behind-proxies.html
SERVEUR_MAX_REQUETES_PAR_MINUTE = # optionnel (600 par défaut) nombre maximum de requêtes par minute par IP
SERVEUR_ADRESSES_IP_AUTORISEES = # Seules ces IP seront autorisées. Les autres ne seront pas servies. Séparées par des ',' s'il y en a plusieurs. Supprimer la variable d'env pour désactiver le filtrage.
```

## accessibilite

Outillage commun des tests d'accessibilité Playwright + [axe](https://github.com/dequelabs/axe-core), exposé par un point
d'entrée séparé pour ne pas imposer Playwright aux usages serveur de la lib :

```typescript
import { problemesDAccessibiliteDeLaPage } from '@lab-anssi/lib/accessibilite';
```

Le projet doit installer lui-même `@playwright/test` et `@axe-core/playwright` (dépendances pair optionnelles).

Une même configuration est partagée par les tests, le `globalSetup` et le `globalTeardown` :

```typescript
// configurationAccessibilite.ts
export const configurationAccessibilite: ConfigurationAccessibilite = {
  nomProduit: 'MonProduit', // titre du rapport
  dossierRapport: join(import.meta.dirname, 'rapport'),
  dossierCaptures: join(import.meta.dirname, 'screenshots'), // optionnel, pour `CheckIntermediaire`
  exclusions: ['lab-anssi-centre-aide'], // optionnel, sélecteurs exclus de l'analyse
};

// globalSetup.ts
export default () => reinitialiseRapport(configurationAccessibilite);

// globalTeardown.ts : écrit `rapport-accessibilite.md` dans le dossier du rapport
export default () => genereRapport(configurationAccessibilite);

// pages.spec.ts
test("La page d'accueil n'a aucune violation grave d'accessibilité", async ({ page }) => {
  await page.goto('/');

  const problemes = await problemesDAccessibiliteDeLaPage(configurationAccessibilite, page);

  expect(problemes.length, messageDErreur(problemes)).toBe(0);
});
```

`problemesDAccessibiliteDeLaPage` échoue si la page répond une erreur HTTP, attend qu'aucune animation (hors boucles
infinies) ne tourne, puis ne renvoie que les violations sérieuses et critiques. Toutes les violations, et les points
qu'axe n'a pas pu trancher, sont consignés dans le rapport.

Pour un parcours en plusieurs étapes, `new CheckIntermediaire(configuration, 'nom-du-parcours').valideEtape(page)`
analyse et capture chaque étape sans interrompre le test au premier problème.
