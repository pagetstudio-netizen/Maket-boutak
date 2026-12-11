import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const support = readFileSync(new URL('../src/screens/SupportScreen.js', import.meta.url), 'utf8');

test('help center shows referral rules, code setup, wallet conversion, and withdrawal limits', () => {
  assert.match(support, /\['Parrainage', 'Comment fonctionne le parrainage TEKO \?'/);
  assert.match(support, /75 Teko coins/);
  assert.match(support, /paiement est vérifié et qu’il confirme avoir reçu sa commande/);
  assert.match(support, /code de parrainage est ajouté automatiquement/);
  assert.match(support, /Ouvrez directement le Wallet TEKO/);
  assert.match(support, /75 Teko coins en 105 FCFA/);
  assert.match(support, /aucun transfert réel d’argent n’est encore connecté/);
  assert.match(support, /Où consulter mes gains et mes invitations/);
});

test('help topics are a horizontal scroll row, not a selection modal', () => {
  assert.match(support, /Rubriques d’aide/);
  assert.match(support, /<ScrollView\s+horizontal/);
  assert.match(support, /onPress=\{\(\) => setTopic\(value\)\}/);
  assert.doesNotMatch(support, /SelectField|Modal/);
});
