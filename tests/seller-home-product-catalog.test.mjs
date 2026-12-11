import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getHomeProductCatalog } from '../src/homeProducts.mjs';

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

test('Home displays the complete public catalog in its two-column product section', () => {
  const home = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');

  assert.match(home, /getPublicSellerProducts\(sv\.products \|\| \[\], sv\.shops \|\| \[\], sv\.shop\)/);
  assert.match(home, /getHomeProductCatalog\(products, publicSellerProducts\)/);
  assert.match(home, /<H t="Tous les produits"/);
  assert.match(home, /allProducts\.slice\(0, 4\)\.map/);
  assert.match(home, /allProducts\.slice\(4\)\.map/);
  assert.doesNotMatch(home, /newArrivals = .*slice\(0, 8\)/);
});
