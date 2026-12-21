const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_GOOGLE_CLIENT_IDS,
  GoogleAuthError,
  configuredGoogleAudiences,
  createGoogleTokenVerifier,
  normalizeGoogleIdentity,
} = require('../teko-google-auth');

const validPayload = {
  aud: DEFAULT_GOOGLE_CLIENT_IDS[0],
  iss: 'https://accounts.google.com',
  exp: 2_000_000_000,
  sub: 'google-subject-123',
  email: 'Buyer@Example.com',
  email_verified: true,
  name: 'Teko Buyer',
};

test('Google audiences default to the configured iOS and Android clients', () => {
  assert.deepEqual(configuredGoogleAudiences(''), [...DEFAULT_GOOGLE_CLIENT_IDS]);
  assert.deepEqual(configuredGoogleAudiences(' ios-client , android-client '), ['ios-client', 'android-client']);
});

test('verified Google claims normalize to a stable subject, lowercase email, and display name', () => {
  assert.deepEqual(normalizeGoogleIdentity(validPayload, DEFAULT_GOOGLE_CLIENT_IDS, 1_900_000_000), {
    sub: 'google-subject-123',
    email: 'buyer@example.com',
    fullName: 'Teko Buyer',
  });
});

test('Google identity rejects unknown audiences, expired tokens, and unverified email', () => {
  assert.throws(
    () => normalizeGoogleIdentity({ ...validPayload, aud: 'another-client' }, DEFAULT_GOOGLE_CLIENT_IDS, 1_900_000_000),
    { code: 'GOOGLE_TOKEN_INVALID' },
  );
  assert.throws(
    () => normalizeGoogleIdentity({ ...validPayload, exp: 1_800_000_000 }, DEFAULT_GOOGLE_CLIENT_IDS, 1_900_000_000),
    { code: 'GOOGLE_TOKEN_INVALID' },
  );
  assert.throws(
    () => normalizeGoogleIdentity({ ...validPayload, email_verified: false }, DEFAULT_GOOGLE_CLIENT_IDS, 1_900_000_000),
    { code: 'GOOGLE_EMAIL_UNVERIFIED' },
  );
});

test('Google verifier checks the signature through the provider library before returning identity', async () => {
  let verifyOptions;
  const verify = createGoogleTokenVerifier({
    audiences: DEFAULT_GOOGLE_CLIENT_IDS,
    client: {
      async verifyIdToken(options) {
        verifyOptions = options;
        return { getPayload: () => validPayload };
      },
    },
    nowSeconds: 1_900_000_000,
  });

  const identity = await verify('signed-google-id-token');
  assert.deepEqual(identity, {
    sub: 'google-subject-123',
    email: 'buyer@example.com',
    fullName: 'Teko Buyer',
  });
  assert.deepEqual(verifyOptions, {
    idToken: 'signed-google-id-token',
    audience: DEFAULT_GOOGLE_CLIENT_IDS,
  });
});

test('Google verifier fails closed when the signature provider rejects the token', async () => {
  const verify = createGoogleTokenVerifier({
    audiences: DEFAULT_GOOGLE_CLIENT_IDS,
    client: { async verifyIdToken() { throw new Error('bad signature'); } },
  });

  await assert.rejects(verify('forged-token'), (error) => {
    assert.ok(error instanceof GoogleAuthError);
    assert.equal(error.code, 'GOOGLE_TOKEN_INVALID');
    assert.equal(error.status, 401);
    return true;
  });
  await assert.rejects(verify(''), { code: 'GOOGLE_TOKEN_INVALID' });
});
