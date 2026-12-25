import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/screens/ContactScreen.js', import.meta.url), 'utf8');

test('client contact screen labels the phone action in French', () => {
  assert.match(source, /label="Téléphone"/);
  assert.match(source, /accessibilityLabel=\{`Appeler le service client au \$\{contact\.phoneNumber\}`\}/);
  assert.doesNotMatch(source, /label="Phone"|accessibilityLabel=\{`Phone /);
});
