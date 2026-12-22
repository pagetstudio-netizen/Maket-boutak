import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createProductionMetroEnv, getDeploymentDomain } = require('../scripts/build-environment.js');

test('production builds require a custom HTTPS domain and reject Replit hosts', () => {
  assert.equal(
    getDeploymentDomain({ TEKO_PUBLIC_DOMAIN: 'https://market.example.com' }),
    'market.example.com',
  );
  assert.equal(
    getDeploymentDomain({ EXPO_PUBLIC_DOMAIN: 'market.example.com' }),
    'market.example.com',
  );
  assert.throws(() => getDeploymentDomain({}), /TEKO_PUBLIC_DOMAIN/);
  assert.throws(
    () => getDeploymentDomain({ TEKO_PUBLIC_DOMAIN: 'https://preview.replit.dev' }),
    /cannot use a Replit host/,
  );
  assert.throws(
    () => getDeploymentDomain({ TEKO_PUBLIC_DOMAIN: 'http://market.example.com' }),
    /HTTPS origin/,
  );
});

test('the production Metro environment removes Replit identifiers and session values', () => {
  const env = createProductionMetroEnv({
    REPLIT_DEV_DOMAIN: 'preview.replit.dev',
    REPLIT_EXPO_SESSION_SECRET: 'do-not-forward',
    REPL_ID: 'replit-project-id',
    EXPO_PUBLIC_REPL_ID: 'public-replit-project-id',
    EXISTING_BUILD_FLAG: 'keep',
  }, 'market.example.com');

  assert.equal(env.EXPO_PUBLIC_DOMAIN, 'market.example.com');
  assert.equal(env.NODE_ENV, 'production');
  assert.equal(env.EXISTING_BUILD_FLAG, 'keep');
  assert.equal(Object.keys(env).some((name) => /^REPLIT_|^REPL_ID$|^EXPO_PUBLIC_REPL_ID$/.test(name)), false);
});
