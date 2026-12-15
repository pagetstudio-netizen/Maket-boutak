const test = require('node:test');
const assert = require('node:assert/strict');
const { nextTekoReference, referenceDay } = require('../teko-reference-codes');

test('formats reference counters with the correct TEKO prefix and UTC date', async () => {
  const queries = [];
  const client = {
    async query(sql, params) {
      queries.push({ sql, params });
      return { rows: [{ last_value: 123456 }] };
    },
  };

  const reference = await nextTekoReference(client, 'CMD', '2026-12-15T23:30:00-05:00');
  assert.match(reference, /^TEKO-CMD-20261216-[A-Z0-9]{5}$/);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].params.slice(0, 2), ['2026-12-16', 'CMD']);
  assert.match(queries[0].sql, /ON CONFLICT \(reference_day, kind\)/);
});

test('rejects invalid reference kinds and dates before database writes', async () => {
  let calls = 0;
  const client = { async query() { calls += 1; return { rows: [{ last_value: 1 }] }; } };

  await assert.rejects(nextTekoReference(client, 'BAD'), { code: 'INVALID_REFERENCE_KIND' });
  await assert.rejects(nextTekoReference(client, 'CMD', 'invalid-date'), { code: 'INVALID_REFERENCE_DATE' });
  assert.equal(calls, 0);
});

test('normalizes valid dates to UTC calendar days', () => {
  assert.equal(referenceDay('2026-12-15T23:30:00-05:00'), '2026-12-16');
});
