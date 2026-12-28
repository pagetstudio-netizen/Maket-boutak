import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('mobile app checks the Plesk version policy and gates its navigation', async () => {
  const [app, gate, manager] = await Promise.all([
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/AppUpdateGate.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/appUpdateManager.mjs', import.meta.url), 'utf8'),
  ]);

  assert.match(app, /primeAppUpdatePolicy/);
  assert.match(app, /<NetworkBoundary onConnectionAvailable=\{handleConnectionAvailable\}>[\s\S]*?<AppUpdateGate networkRetryCount=\{networkRetryCount\}>\s*<AppNavigation\s+onboardingCompleted=\{onboardingCompleted\}/);
  assert.match(manager, /\/v1\/app\/update-policy/);
  assert.match(manager, /\/v1\/app\/update-events/);
  assert.match(manager, /Linking\.openURL/);
  assert.match(gate, /AppState\.addEventListener/);
  assert.match(gate, /consumePrimedAppUpdatePolicy/);
  assert.doesNotMatch(gate, /Vérification de TEKO|Nous vérifions les mises à jour/);
  assert.match(gate, /Mise à jour obligatoire/);
  assert.match(gate, /Une nouvelle version de l'application est disponible\. Veuillez mettre à jour pour continuer\./);
  assert.match(gate, /Mettre à jour/);
  assert.match(gate, /offline-shopkeeper\.jpg/);
  assert.match(gate, /offline-gradient\.png/);
  assert.match(gate, /resolveUpdateStoreTarget\(latest, Platform\.OS\)/);
  assert.match(gate, /checkAppUpdatePolicy\(\{ record: false \}\)/);
  assert.match(gate, /BackHandler\.addEventListener\('hardwareBackPress'/);
  assert.match(gate, /La mise à jour sur l’App Store est en cours de déploiement/);
  assert.match(gate, /Le lien de mise à jour n’est pas encore disponible/);
  assert.doesNotMatch(gate, /button-update-required.*Plus tard/);
  assert.match(gate, /Impossible de contacter le service TEKO pour vérifier la version/);
  assert.doesNotMatch(gate, /Vérifiez votre connexion internet/);
  assert.match(gate, /Plus tard/);
  assert.match(gate, /TekoPressable/);
});
