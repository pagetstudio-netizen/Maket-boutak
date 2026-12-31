'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const schema = fs.readFileSync(
  path.join(__dirname, '..', 'teko-api-schema.sql'),
  'utf8',
);

test('every marketplace table has row-level security enabled', () => {
  const createdTables = new Set(
    [...schema.matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+([a-z_][a-z0-9_]*)/gi)]
      .map((match) => match[1].toLowerCase()),
  );
  const securedTables = new Set(
    [...schema.matchAll(/ALTER TABLE\s+([a-z_][a-z0-9_]*)\s+ENABLE ROW LEVEL SECURITY/gi)]
      .map((match) => match[1].toLowerCase()),
  );
  const missingSecurity = [...createdTables].filter((table) => !securedTables.has(table));

  assert.ok(createdTables.size > 0, 'schema should declare marketplace tables');
  assert.deepEqual(missingSecurity, []);
});
