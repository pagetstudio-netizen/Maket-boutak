'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  SITEVERIFY_URL,
  TurnstileError,
  getPublicTurnstileConfig,
  verifyTurnstile,
} = require('../teko-turnstile');

const configuredEnv = {
  CF_TURNSTILE_SITE_KEY: 'site-key-public',
  CF_TURNSTILE_SECRET_KEY: 'secret-key-private',
};

test('Turnstile remains disabled when neither key is configured', async () => {
  assert.deepEqual(getPublicTurnstileConfig({}), { enabled: false, siteKey: null });
  assert.deepEqual(await verifyTurnstile({
    token: '',
    action: 'admin_login',
    expectedHostname: null,
    env: {},
  }), { enabled: false });
});

test('Turnstile configuration requires both keys and only returns the public one', () => {
  assert.deepEqual(getPublicTurnstileConfig(configuredEnv), {
    enabled: true,
    siteKey: 'site-key-public',
  });
  assert.throws(
    () => getPublicTurnstileConfig({ CF_TURNSTILE_SITE_KEY: 'site-key-public' }),
    { status: 503, code: 'TURNSTILE_CONFIGURATION_INCOMPLETE' },
  );
});

test('Turnstile sends the token to Siteverify and checks hostname and action', async () => {
  let request;
  const result = await verifyTurnstile({
    token: 'single-use-token',
    action: 'admin_login',
    expectedHostname: 'admin.example.test',
    env: configuredEnv,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        async json() {
          return { success: true, action: 'admin_login', hostname: 'admin.example.test' };
        },
      };
    },
  });
  assert.deepEqual(result, { enabled: true });
  assert.equal(request.url, SITEVERIFY_URL);
  assert.equal(request.options.method, 'POST');
  assert.match(String(request.options.body), /secret=secret-key-private/);
  assert.match(String(request.options.body), /response=single-use-token/);
});

test('Turnstile rejects a missing, failed, wrong-action, or wrong-host token', async () => {
  await assert.rejects(
    verifyTurnstile({
      token: '',
      action: 'admin_login',
      expectedHostname: 'admin.example.test',
      env: configuredEnv,
      fetchImpl: async () => { throw new Error('Must not call Siteverify without a token'); },
    }),
    (error) => error instanceof TurnstileError && error.code === 'TURNSTILE_REQUIRED',
  );

  for (const verification of [
    { success: false, action: 'admin_login', hostname: 'admin.example.test' },
    { success: true, action: 'admin_wallet_adjustment', hostname: 'admin.example.test' },
    { success: true, action: 'admin_login', hostname: 'attacker.example.test' },
  ]) {
    await assert.rejects(
      verifyTurnstile({
        token: 'single-use-token',
        action: 'admin_login',
        expectedHostname: 'admin.example.test',
        env: configuredEnv,
        fetchImpl: async () => ({ ok: true, async json() { return verification; } }),
      }),
      (error) => error instanceof TurnstileError && error.code === 'TURNSTILE_INVALID',
    );
  }
});

test('Turnstile reports Cloudflare request failures without leaking credentials', async () => {
  await assert.rejects(
    verifyTurnstile({
      token: 'single-use-token',
      action: 'admin_login',
      expectedHostname: 'admin.example.test',
      env: configuredEnv,
      fetchImpl: async () => { throw new Error('network failure'); },
    }),
    (error) => error instanceof TurnstileError
      && error.status === 503
      && error.code === 'TURNSTILE_UNAVAILABLE'
      && !error.message.includes('secret-key-private'),
  );
});
