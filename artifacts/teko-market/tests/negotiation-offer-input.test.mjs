import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const screenSource = readFileSync(
  new URL('../src/screens/NegotiationChatScreen.js', import.meta.url),
  'utf8',
);

test('price proposal opens with an empty amount for manual entry', () => {
  const openOfferModal = screenSource.match(
    /const openOfferModal = \(\) => \{([\s\S]*?)\n  \};/,
  )?.[1];

  assert.ok(openOfferModal, 'offer modal opener should exist');
  assert.match(openOfferModal, /setOfferPriceInput\(''\)/);
  assert.doesNotMatch(openOfferModal, /conversation\?\.product\?\.price|Math\.round/);
  assert.match(screenSource, /value=\{offerPriceInput\}/);
  assert.match(screenSource, /placeholder="Saisissez le montant souhaité"/);
  assert.match(screenSource, /setOfferPriceInput\(value\)/);
});
