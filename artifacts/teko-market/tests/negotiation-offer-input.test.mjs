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

test('blocked contact, link, and social sharing opens a clear dismissible dialog', () => {
  assert.match(screenSource, /const \{ user, catalog, add, showActionFeedback, showActionModal \} = useCart\(\)/);
  assert.match(screenSource, /error\.code === 'CONTACT_SHARING_BLOCKED'[\s\S]*?showActionModal\('Partage non autorisé'/);
  assert.match(screenSource, /contacts \(téléphone ou e-mail\), de liens et de réseaux sociaux n’est pas autorisé/);
  assert.match(screenSource, /Les tentatives répétées peuvent être transmises à l’équipe de modération TEKO/);
  assert.doesNotMatch(screenSource, /moderationBanner|setModerationWarning/);
});
