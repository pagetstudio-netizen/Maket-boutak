import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getHomeProductCatalog, takeUniqueProducts } from '../src/homeProducts.mjs';

test('Home catalog includes every demo and public seller product once by ID', () => {
  const catalog = getHomeProductCatalog(
    [
      { id: 'demo-1', name: 'Produit demo' },
      { id: 'shared-id', name: 'Ancien produit' },
    ],
    [
      { id: 'seller-1', name: 'Produit vendeur' },
      { id: 'shared-id', name: 'Produit public vendeur' },
    ],
  );

  assert.deepEqual(catalog.map((product) => product.id), ['demo-1', 'shared-id', 'seller-1']);
  assert.equal(catalog.find((product) => product.id === 'shared-id').name, 'Produit public vendeur');
});

test('Home product sections share a 35-card cap without repeating product IDs', () => {
  const seen = new Set();
  const firstSection = takeUniqueProducts([{ id: '1' }, { id: '2' }], seen, 2);
  const nextSection = takeUniqueProducts([{ id: '2' }, { id: '3' }], seen, 2);
  assert.deepEqual([...firstSection, ...nextSection].map((product) => product.id), ['1', '2', '3']);
});

test('Home caps product cards at 35 and links to the full Market catalog', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');

  assert.match(home, /getHomeProductCatalog\(catalog\.products \|\| \[\], \[\]\)/);
  assert.match(home, /catalog\.ads \|\| \[\]/);
  assert.match(home, /const MAX_HOME_PRODUCTS = 35/);
  assert.match(home, /takeUniqueProducts/);
  assert.match(home, /MAX_HOME_PRODUCTS - selectedHomeProductCount/);
  assert.match(home, /Aller sur l’onglet Market pour voir tous les produits/);
  assert.match(home, /navigation\.navigate\('Market'\)/);
  assert.doesNotMatch(home, /allProducts\.slice/);
  assert.doesNotMatch(home, /newArrivals = .*slice\(0, 8\)/);
});
