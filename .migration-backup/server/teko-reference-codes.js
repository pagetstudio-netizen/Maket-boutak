const { randomInt } = require('node:crypto');

const REFERENCE_KINDS = new Set(['CMD', 'TXN', 'PAY', 'REF']);
const REFERENCE_BASE = 36;
const REFERENCE_WIDTH = 5;
const MAX_REFERENCE_COUNTER = REFERENCE_BASE ** REFERENCE_WIDTH - 1;
const MIN_RANDOM_COUNTER = 100_000;

function referenceDay(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw Object.assign(new Error('A valid reference date is required.'), { code: 'INVALID_REFERENCE_DATE' });
  }
  return date.toISOString().slice(0, 10);
}

async function nextTekoReference(client, kind, value = new Date()) {
  if (!REFERENCE_KINDS.has(kind)) {
    throw Object.assign(new Error('Unsupported TEKO reference type.'), { code: 'INVALID_REFERENCE_KIND' });
  }
  const day = referenceDay(value);
  const initialCounter = randomInt(MIN_RANDOM_COUNTER, MAX_REFERENCE_COUNTER);
  const result = await client.query(
    `INSERT INTO teko_reference_counters (reference_day, kind, last_value)
     VALUES ($1::date, $2, $3)
     ON CONFLICT (reference_day, kind)
     DO UPDATE SET last_value = teko_reference_counters.last_value + 1
     RETURNING last_value`,
    [day, kind, initialCounter],
  );
  const counter = Number(result.rows[0]?.last_value);
  if (!Number.isSafeInteger(counter) || counter < 1 || counter > MAX_REFERENCE_COUNTER) {
    throw Object.assign(new Error('TEKO reference space is exhausted for this day.'), { code: 'REFERENCE_SPACE_EXHAUSTED' });
  }
  const suffix = counter.toString(REFERENCE_BASE).toUpperCase().padStart(REFERENCE_WIDTH, '0');
  return `TEKO-${kind}-${day.replaceAll('-', '')}-${suffix}`;
}

module.exports = {
  MAX_REFERENCE_COUNTER,
  nextTekoReference,
  referenceDay,
};
