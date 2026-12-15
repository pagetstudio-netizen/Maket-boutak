import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));
const sharedSource = readFileSync(new URL('../src/TekoPressable.js', import.meta.url), 'utf8');

function listJavaScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listJavaScriptFiles(path) : entry.name.endsWith('.js') ? [path] : [];
  });
}

test('application buttons use the shared ripple and left-to-right sweep feedback', () => {
  assert.match(sharedSource, /android_ripple=\{Platform\.OS === 'android' && !noFeedback \? ripple : undefined\}/);
  assert.match(sharedSource, /Animated\.timing\(sweep/);
  assert.match(sharedSource, /duration: 600/);
  assert.match(sharedSource, /Easing\.inOut\(Easing\.quad\)/);
  assert.match(sharedSource, /translateX: sweep\.interpolate/);
  assert.match(sharedSource, /function isBackdropStyle/);

  const appPressableFiles = listJavaScriptFiles(sourceRoot)
    .filter((path) => !path.endsWith('TekoPressable.js'))
    .filter((path) => /<Pressable\b/.test(readFileSync(path, 'utf8')));

  assert.ok(appPressableFiles.length >= 20, 'shared feedback should cover the application screens');
  for (const path of appPressableFiles) {
    const source = readFileSync(path, 'utf8');
    assert.match(
      source,
      /import \{ Pressable \} from ['"][^'"]*TekoPressable['"]/,
      `${relative(sourceRoot, path)} should import the shared animated Pressable`,
    );
  }
});
