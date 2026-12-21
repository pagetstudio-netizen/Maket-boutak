'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resolveSafeStaticPath } = require('../static-path');

test('resolves static files within the canonical build root', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'teko-static-root-'));
  try {
    const asset = path.join(root, 'assets');
    fs.mkdirSync(asset);
    fs.writeFileSync(path.join(asset, 'app.js'), 'ok');
    assert.equal(resolveSafeStaticPath(root, '/assets/app.js'), path.join(asset, 'app.js'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects encoded traversal, malformed encoding, and files reached through symlinks', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'teko-static-root-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'teko-static-outside-'));
  try {
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'private');
    fs.symlinkSync(outside, path.join(root, 'linked'), 'dir');
    assert.equal(resolveSafeStaticPath(root, '/%2e%2e/teko-static-outside/secret.txt'), null);
    assert.equal(resolveSafeStaticPath(root, '/%E0%A4%A'), null);
    assert.equal(resolveSafeStaticPath(root, '/linked/secret.txt'), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});
