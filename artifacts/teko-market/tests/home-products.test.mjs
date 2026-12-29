import test from 'node:test';
import assert from 'node:assert/strict';
import { getHomePopularProducts } from '../src/homeProducts.mjs';

test('recently viewed products move into popular products before the rating-ranked catalog', () => {
  const viewed = { id: 'viewed', rating: 1 };
  const anotherRecent = { id: 'another-recent', rating: 2 };
  const highestRated = { id: 'highest-rated', rating: 5 };
  const nextHighest = { id: 'next-highest', rating: 4 };
  const seenIds = new Set(['viewed', 'another-recent', 'followed']);

  const popular = getHomePopularProducts(
    [highestRated, anotherRecent, nextHighest, { id: 'followed' }],
    [viewed, anotherRecent],
    seenIds,
    3,
  );

  assert.deepEqual(popular.map((product) => product.id), [
    'viewed',
    'another-recent',
    'highest-rated',
  ]);
  assert.equal(seenIds.has('followed'), true);
  assert.equal(seenIds.has('viewed'), true);
  assert.equal(seenIds.has('highest-rated'), true);
});

test('popular products remain unique and respect the display limit', () => {
  const seenIds = new Set(['already-shown']);
  const popular = getHomePopularProducts(
    [
      { id: 'already-shown' },
      { id: 'popular-1' },
      { id: 'popular-1' },
      { id: 'popular-2' },
    ],
    [{ id: 'popular-1' }],
    seenIds,
    2,
  );

  assert.deepEqual(popular.map((product) => product.id), ['popular-1', 'popular-2']);
});

test('popular products keep their existing ranking when no products were recently viewed', () => {
  const popular = getHomePopularProducts(
    [{ id: 'top' }, { id: 'next' }, { id: 'last' }],
    [],
    new Set(),
    2,
  );

  assert.deepEqual(popular.map((product) => product.id), ['top', 'next']);
});
