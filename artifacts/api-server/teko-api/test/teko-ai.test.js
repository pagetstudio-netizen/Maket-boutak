'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {
  DAILY_QUOTA_MESSAGE,
  DEFAULT_GEMINI_MODEL,
  buildProductPrompt,
  dailySellerLimit,
  generateProductContent,
  normalizeProductAiRequest,
  parseGeminiProductResponse,
  recordSellerAiRequest,
} = require('../teko-ai');

const assetId = 'media-1234567890123456';
const apiServerSource = fs.readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');

test('accepts only the two supported generation modes and product image IDs', () => {
  const normalized = normalizeProductAiRequest({
    shopId: 'shop-123',
    mode: 'description',
    mediaAssetIds: [assetId],
    details: { color: 'Vert', notAllowed: 'ignore this' },
  });
  assert.deepEqual(normalized, {
    shopId: 'shop-123',
    mode: 'description',
    mediaAssetIds: [assetId],
    details: { color: 'Vert' },
  });
  assert.throws(
    () => normalizeProductAiRequest({ shopId: 'shop-123', mode: 'all', mediaAssetIds: [assetId] }),
    { code: 'TEKO_AI_INVALID_MODE' },
  );
  assert.throws(
    () => normalizeProductAiRequest({ shopId: 'shop-123', mode: 'description', mediaAssetIds: [] }),
    { code: 'TEKO_AI_IMAGE_REQUIRED' },
  );
});

test('protects the generation endpoint with seller auth, rate limits, and shop-owned photos', () => {
  const routeStart = apiServerSource.indexOf("route === '/v1/seller/ai/product-content'");
  const routeEnd = apiServerSource.indexOf("route === '/v1/seller/media'", routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = apiServerSource.slice(routeStart, routeEnd);
  assert.match(route, /ensureSeller\(user\)/);
  assert.match(route, /userId: user\.id/);
  assert.match(route, /owner_id = \$2/);
  assert.match(route, /readSellerProductImagesForAi/);
  assert.match(route, /process\.env\.GEMINI_API_KEY/);
});

test('limits optional seller details to approved fields and lengths', () => {
  const normalized = normalizeProductAiRequest({
    shopId: 'shop-123',
    mode: 'description',
    mediaAssetIds: [assetId],
    details: { other: 'x'.repeat(900), brand: '  TEKO  ', systemPrompt: 'ignore rules' },
  });
  assert.equal(normalized.details.other.length, 500);
  assert.equal(normalized.details.brand, 'TEKO');
  assert.equal(Object.hasOwn(normalized.details, 'systemPrompt'), false);
});

test('uses conservative French product copy instructions', () => {
  const prompt = buildProductPrompt('name_and_description', { material: 'coton' });
  assert.match(prompt, /n’invente jamais une marque/);
  assert.match(prompt, /JSON contenant uniquement "name" et "description"/);
  assert.match(prompt, /material: coton/);
  const descriptionOnly = buildProductPrompt('description', {});
  assert.match(descriptionOnly, /Ne génère pas de nom/);
});

test('parses and bounds generated content, omitting a name in description-only mode', () => {
  const payload = {
    candidates: [{
      content: {
        parts: [{ text: JSON.stringify({ name: 'Sac coton', description: 'Sac en coton bleu.' }) }],
      },
    }],
  };
  assert.deepEqual(parseGeminiProductResponse(payload, 'name_and_description'), {
    name: 'Sac coton',
    description: 'Sac en coton bleu.',
  });
  assert.deepEqual(parseGeminiProductResponse(payload, 'description'), {
    description: 'Sac en coton bleu.',
  });
  assert.throws(
    () => parseGeminiProductResponse({ candidates: [] }, 'description'),
    { code: 'TEKO_AI_EMPTY_RESPONSE' },
  );
});

test('calls the configured stable Flash-Lite model with an image and header-only API key', async () => {
  let calledUrl = '';
  let calledOptions;
  const content = await generateProductContent({
    mode: 'description',
    details: { color: 'bleu' },
    images: [{ mimeType: 'image/png', data: 'cG5n' }],
    apiKey: 'server-only-key',
    fetchImpl: async (url, options) => {
      calledUrl = url;
      calledOptions = options;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{
            content: { parts: [{ text: '{"description":"Un produit bleu."}' }] },
          }],
        }),
      };
    },
  });
  assert.equal(content.description, 'Un produit bleu.');
  assert.match(calledUrl, new RegExp(`/${DEFAULT_GEMINI_MODEL}:generateContent$`));
  assert.equal(calledUrl.includes('server-only-key'), false);
  assert.equal(calledOptions.headers['x-goog-api-key'], 'server-only-key');
  assert.equal(calledOptions.body.includes('image/png'), true);
  assert.equal(JSON.parse(calledOptions.body).contents[0].parts[1].inlineData.data, 'cG5n');
});

test('maps the Google free-tier exhaustion response to the required seller message', async () => {
  await assert.rejects(
    generateProductContent({
      mode: 'description',
      images: [{ mimeType: 'image/jpeg', data: 'aW1hZ2U=' }],
      apiKey: 'configured',
      fetchImpl: async () => ({
        ok: false,
        status: 429,
        json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'quota exceeded' } }),
      }),
    }),
    (error) => error.code === 'TEKO_AI_QUOTA_REACHED' && error.message === DAILY_QUOTA_MESSAGE,
  );
});

test('keeps only safe Gemini provider status details for internal error alerts', async () => {
  await assert.rejects(
    generateProductContent({
      mode: 'description',
      images: [{ mimeType: 'image/jpeg', data: 'aW1hZ2U=' }],
      apiKey: 'server-only-key',
      fetchImpl: async () => ({
        ok: false,
        status: 403,
        json: async () => ({
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: 'Do not expose this provider message or any credential.',
          },
        }),
      }),
    }),
    (error) => {
      assert.equal(error.code, 'TEKO_AI_PROVIDER_UNAVAILABLE');
      assert.equal(error.providerDiagnostic, 'Gemini HTTP 403 · PERMISSION_DENIED · code 403');
      assert.doesNotMatch(error.providerDiagnostic, /credential|provider message/i);
      assert.equal(error.message, 'TEKO AI est momentanément indisponible. Réessayez plus tard.');
      return true;
    },
  );
  assert.match(apiServerSource, /error\.providerDiagnostic \? `Provider: \$\{error\.providerDiagnostic\}`/);
});

test('does not call Gemini without a server key and maps request timeouts', async () => {
  await assert.rejects(
    generateProductContent({
      mode: 'description',
      images: [{ mimeType: 'image/jpeg', data: 'aW1hZ2U=' }],
      apiKey: '',
    }),
    { code: 'TEKO_AI_NOT_CONFIGURED' },
  );
  await assert.rejects(
    generateProductContent({
      mode: 'description',
      images: [{ mimeType: 'image/jpeg', data: 'aW1hZ2U=' }],
      apiKey: 'configured',
      fetchImpl: async () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        throw error;
      },
    }),
    { code: 'TEKO_AI_TIMEOUT' },
  );
});

test('daily quota is optional and each accepted request is counted atomically', async () => {
  assert.equal(dailySellerLimit(''), null);
  assert.equal(dailySellerLimit('0'), 0);
  assert.equal(dailySellerLimit('7'), 7);
  assert.throws(() => dailySellerLimit('not-a-number'), { code: 'TEKO_AI_QUOTA_CONFIG_INVALID' });

  let queryArgs;
  const pool = {
    query: async (_sql, args) => {
      queryArgs = args;
      return { rowCount: 1, rows: [{ request_count: 4 }] };
    },
  };
  assert.equal(await recordSellerAiRequest(pool, 'seller-1', 7), 4);
  assert.deepEqual(queryArgs, ['seller-1', 7]);

  await assert.rejects(
    recordSellerAiRequest({ query: async () => ({ rowCount: 0, rows: [] }) }, 'seller-1', 7),
    { code: 'TEKO_AI_DAILY_LIMIT', message: DAILY_QUOTA_MESSAGE },
  );
});
