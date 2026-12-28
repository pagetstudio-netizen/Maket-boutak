import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getImageUri } from '../src/imageSource.mjs';

const chat = readFileSync(new URL('../src/screens/NegotiationChatScreen.js', import.meta.url), 'utf8');
const inbox = readFileSync(new URL('../src/screens/NegotiationsInboxScreen.js', import.meta.url), 'utf8');

test('negotiation images accept both legacy strings and shop media objects', () => {
  const url = 'https://images.example.test/shop-logo.webp';
  assert.equal(getImageUri(url), url);
  assert.equal(getImageUri({ uri: url, mediaAssetId: 'asset-1' }), url);
  assert.equal(getImageUri({ image: url }), url);
  assert.equal(getImageUri({ icon: 'storefront' }), null);
  assert.equal(getImageUri('  '), null);
});

test('buyer discussion renders a plain URI from the shop logo object', () => {
  assert.match(chat, /getImageUri\(conversation\?\.shop\?\.logo\)/);
  assert.doesNotMatch(chat, /uri:\s*conversation\.shop\.logo/);
  assert.match(chat, /getImageUri\(conversation\?\.product\?\.image\)/);
});

test('negotiation inbox normalizes product images before passing them to native Image', () => {
  assert.match(inbox, /getImageUri\(item\.product\?\.image\)/);
  assert.doesNotMatch(inbox, /uri:\s*item\.product\.image/);
});
