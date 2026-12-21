import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const inbox = readFileSync(new URL('../src/screens/NegotiationsInboxScreen.js', import.meta.url), 'utf8');
const sellerNavigation = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');

test('seller drawer identifies the negotiations inbox as seller-facing', () => {
  assert.match(sellerNavigation, /route === 'NegotiationsInbox'[\s\S]*?navigate\(route, \{ audience: 'seller' \}\)/);
  assert.match(inbox, /route\?\.params\?\.audience === 'seller' \|\| user\?\.role === 'Vendeur'/);
});

test('seller empty state explains where customer negotiation messages appear', () => {
  assert.match(inbox, /Aucun message client pour le moment/);
  assert.match(inbox, /Quand vos clients cliquent sur « Négocier le prix », leurs messages s’affichent ici\./);
  assert.doesNotMatch(inbox, /démarrer une discussion avec le vendeur/);
});
