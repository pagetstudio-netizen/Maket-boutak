import assert from 'node:assert/strict';
import test from 'node:test';
import referenceCodes from '../server/teko-reference-codes.js';

const { MAX_REFERENCE_COUNTER, nextTekoReference } = referenceCodes;

function createCounterClient() {
  const counters = new Map();
  return {
    counters,
    async query(sql, [day, kind, initialCounter]) {
      assert.match(sql, /INSERT INTO teko_reference_counters/);
      const key = `${day}:${kind}`;
      const nextValue = counters.has(key) ? counters.get(key) + 1 : initialCounter;
      counters.set(key, nextValue);
      return { rows: [{ last_value: nextValue }] };
    },
  };
}

test('server references use separate date-scoped, incrementing unique counters', async () => {
  const client = createCounterClient();
  const date = new Date('2026-12-15T16:40:00.000Z');
  const firstCommand = await nextTekoReference(client, 'CMD', date);
  const secondCommand = await nextTekoReference(client, 'CMD', date);
  const references = [
    firstCommand,
    secondCommand,
    await nextTekoReference(client, 'TXN', date),
    await nextTekoReference(client, 'PAY', date),
    await nextTekoReference(client, 'REF', date),
  ];

  assert.ok(references.every((reference) => /^TEKO-(CMD|TXN|PAY|REF)-20261215-[A-Z0-9]{5}$/.test(reference)));
  assert.equal(new Set(references).size, references.length);
  const firstSuffix = firstCommand.split('-').at(-1);
  const secondSuffix = secondCommand.split('-').at(-1);
  assert.equal(parseInt(secondSuffix, 36), parseInt(firstSuffix, 36) + 1);
  assert.equal(client.counters.get('2026-12-15:CMD'), parseInt(secondSuffix, 36));
  assert.equal(client.counters.get('2026-12-15:TXN') > 0, true);
});

test('server references reject invalid kinds and exhausted counters', async () => {
  const client = createCounterClient();
  await assert.rejects(nextTekoReference(client, 'ORDER'), { code: 'INVALID_REFERENCE_KIND' });

  const exhaustedClient = {
    async query() {
      return { rows: [{ last_value: MAX_REFERENCE_COUNTER + 1 }] };
    },
  };
  await assert.rejects(nextTekoReference(exhaustedClient, 'CMD'), { code: 'REFERENCE_SPACE_EXHAUSTED' });
});
