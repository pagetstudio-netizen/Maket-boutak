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
  assert.match(app, /<AppUpdateGate>\s*<AppNavigation\s+onboardingCompleted=\{onboardingCompleted\}/);
  assert.match(manager, /\/v1\/app\/update-policy/);
  assert.match(manager, /\/v1\/app\/update-events/);
  assert.match(manager, /Linking\.openURL/);
  assert.match(gate, /AppState\.addEventListener/);
  assert.match(gate, /consumePrimedAppUpdatePolicy/);
  assert.doesNotMatch(gate, /Vérification de TEKO|Nous vérifions les mises à jour/);
  assert.match(gate, /Mise à jour nécessaire/);
  assert.match(gate, /Mettre à jour maintenant/);
  assert.match(gate, /Impossible de contacter le service TEKO pour vérifier la version/);
  assert.doesNotMatch(gate, /Vérifiez votre connexion internet/);
  assert.match(gate, /Plus tard/);
  assert.match(gate, /TekoPressable/);
});
