const { randomInt } = require('node:crypto');

const MAX_REFERENCE_COUNTER = 36 ** 5 - 1;
const MIN_INITIAL_COUNTER = 100_000;
const KINDS = new Set(['CMD', 'TXN', 'PAY', 'REF']);

function referenceDay(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw Object.assign(new Error('Reference date is invalid.'), { code: 'INVALID_REFERENCE_DATE' });
  }
  return date.toISOString().slice(0, 10);
}

async function nextTekoReference(client, kind, value = new Date()) {
  if (!KINDS.has(kind)) {
    throw Object.assign(new Error('Reference kind is invalid.'), { code: 'INVALID_REFERENCE_KIND' });
  }
  const day = referenceDay(value);
  const initialValue = randomInt(MIN_INITIAL_COUNTER, MAX_REFERENCE_COUNTER);
  const result = await client.query(
    `INSERT INTO teko_reference_counters (reference_day, kind, last_value)
     VALUES ($1::date, $2, $3)
     ON CONFLICT (reference_day, kind)
     DO UPDATE SET last_value = teko_reference_counters.last_value + 1, updated_at = now()
     RETURNING last_value`,
    [day, kind, initialValue],
  );
  const counter = Number(result.rows[0]?.last_value);
  if (!Number.isSafeInteger(counter) || counter < 1 || counter > MAX_REFERENCE_COUNTER) {
    throw Object.assign(new Error('Reference code space is exhausted.'), { code: 'REFERENCE_SPACE_EXHAUSTED' });
  }
  const compactDay = day.replaceAll('-', '');
  const suffix = counter.toString(36).toUpperCase().padStart(5, '0');
  return `TEKO-${kind}-${compactDay}-${suffix}`;
}

module.exports = { MAX_REFERENCE_COUNTER, nextTekoReference, referenceDay };
