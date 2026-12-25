import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { activateCertificationSubscription } from '../../api-server/teko-api/teko-certification-subscriptions.js';
import { runCertificationReminders, sendExpoPushMessages } from '../../api-server/teko-api/teko-api-certification-reminders.js';

test('certification subscriptions create pending records but never activate before confirmed payment', async () => {
  const [screens, cart, api, schema] = await Promise.all([
    readFile(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-schema.sql', import.meta.url), 'utf8'),
  ]);

  assert.match(screens, /5 000 F CFA par mois/);
  assert.match(screens, /Préparer mon abonnement/);
  assert.match(screens, /Préparer le renouvellement/);
  assert.match(screens, /Historique des abonnements/);
  assert.match(screens, /aucun badge n’est activé avant confirmation/);
  assert.doesNotMatch(screens, /prepared_locally|Demande préparée/);
  assert.match(cart, /\/v1\/seller\/certification-subscriptions/);
  assert.match(cart, /\/v1\/me\/push-token/);
  assert.match(api, /CERTIFICATION_PRODUCTS_REQUIRED/);
  assert.match(api, /CERTIFICATION_KYC_REQUIRED/);
  assert.match(api, /VALUES \(\$1, \$2, \$3, 5000, 'pending_payment', 'pending'/);
  assert.match(api, /paymentAvailable: false/);
  assert.match(schema, /amount_xof integer NOT NULL DEFAULT 5000 CHECK \(amount_xof = 5000\)/);
  assert.match(schema, /status IN \('pending_payment', 'active', 'expired', 'cancelled'\)/);
});

test('seller certification requirements are presented as numbered steps with completed states', async () => {
  const screens = await readFile(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8');
  assert.match(screens, /Étape \{index \+ 1\}/);
  assert.match(screens, /item\.complete \? 'Terminée' : 'À compléter'/);
  assert.match(screens, /\{completedRequirementCount\}\/\{requirements\.length\} étapes terminées/);
  assert.match(screens, /accessibilityRole="progressbar"/);
  assert.match(screens, /item\.complete && s\.certStepCardComplete/);
});

test('a confirmed payment starts one month and records the active certification', async () => {
  const queries = [];
  const pending = {
    id: 'certsub-1',
    owner_id: 'seller-1',
    shop_id: 'shop-1',
    amount_xof: 5000,
    status: 'pending_payment',
    payment_status: 'pending',
    provider_reference: null,
  };
  const active = {
    ...pending,
    status: 'active',
    payment_status: 'paid',
    starts_at: '2026-12-14T10:00:00.000Z',
    expires_at: '2027-01-14T10:00:00.000Z',
  };
  const client = {
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes('FOR UPDATE')) return { rowCount: 1, rows: [pending] };
      if (sql.includes('WITH billing_start')) return { rowCount: 1, rows: [active] };
      return { rowCount: 1, rows: [] };
    },
  };

  const result = await activateCertificationSubscription(client, {
    subscriptionId: 'certsub-1',
    paymentMethod: 'mixx',
    providerReference: 'MIX-REF-100',
    confirmedAmountXof: 5000,
    actorUserId: 'admin-1',
  });
  assert.equal(result.status, 'active');
  assert.equal(result.payment_status, 'paid');
  assert.ok(queries.some((sql) => sql.includes('certificationExpiresAt')));
  assert.ok(queries.some((sql) => sql.includes('Certification activée')));
  assert.ok(queries.some((sql) => sql.includes('certification_payment_confirmed')));
});

test('payment activation rejects unverified or unsupported methods', async () => {
  let queryCount = 0;
  const client = { query: async () => { queryCount += 1; return { rowCount: 0, rows: [] }; } };
  await assert.rejects(
    activateCertificationSubscription(client, {
      subscriptionId: 'certsub-1',
      paymentMethod: 'unknown',
      providerReference: 'REF-1',
      confirmedAmountXof: 5000,
    }),
    { code: 'INVALID_PAYMENT_METHOD' },
  );
  await assert.rejects(
    activateCertificationSubscription(client, {
      subscriptionId: 'certsub-1',
      paymentMethod: 'mixx',
      providerReference: '',
      confirmedAmountXof: 5000,
    }),
    { code: 'PAYMENT_REFERENCE_REQUIRED' },
  );
  assert.equal(queryCount, 0);
});

test('payment activation requires an administrator actor before it can change state', async () => {
  const client = {
    query: async () => ({
      rowCount: 1,
      rows: [{
        id: 'certsub-1',
        owner_id: 'seller-1',
        shop_id: 'shop-1',
        amount_xof: 5000,
        status: 'pending_payment',
        payment_status: 'pending',
        provider_reference: null,
      }],
    }),
  };
  await assert.rejects(
    activateCertificationSubscription(client, {
      subscriptionId: 'certsub-1',
      paymentMethod: 'mixx',
      providerReference: 'MIX-REF-100',
      confirmedAmountXof: 5000,
    }),
    { code: 'ADMIN_ACTOR_REQUIRED' },
  );
});

test('payment activation rejects a partial or excess amount', async () => {
  const client = {
    query: async () => ({
      rowCount: 1,
      rows: [{
        id: 'certsub-1',
        owner_id: 'seller-1',
        shop_id: 'shop-1',
        amount_xof: 5000,
        status: 'pending_payment',
        payment_status: 'pending',
        provider_reference: null,
      }],
    }),
  };
  await assert.rejects(
    activateCertificationSubscription(client, {
      subscriptionId: 'certsub-1',
      paymentMethod: 'mixx',
      providerReference: 'MIX-REF-100',
      confirmedAmountXof: 4999,
    }),
    { code: 'PAYMENT_AMOUNT_MISMATCH' },
  );
});

test('certification reminders use server push and revoke the badge at expiry', async () => {
  const [worker, server, readme, migration, push] = await Promise.all([
    readFile(new URL('../../api-server/teko-api/teko-api-certification-reminders.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/README.md', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-migrate.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-push.js', import.meta.url), 'utf8'),
  ]);
  assert.match(push, /exp\.host\/--\/api\/v2\/push\/send/);
  assert.match(worker, /interval '5 days'/);
  assert.match(worker, /interval '2 days'/);
  assert.match(worker, /SET status = 'expired'/);
  assert.match(worker, /jsonb_build_object\('cert', false\)/);
  assert.match(server, /route === '\/v1\/me\/push-token'/);
  assert.match(server, /route === '\/v1\/seller\/certification-subscriptions'/);
  assert.match(readme, /npm run certification:reminders/);
  assert.match(migration, /MIGRATION_VERSION = 29/);
});

test('reminder job persists an in-app notification when no push device is registered', async () => {
  const queries = [];
  const client = {
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes('FROM teko_seller_certification_subscriptions') && sql.includes('FOR UPDATE')) {
        return {
          rowCount: 1,
          rows: [{ id: 'certsub-1', owner_id: 'seller-1', shop_id: 'shop-1', status: 'active', expires_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) }],
        };
      }
      if (sql.includes('INSERT INTO teko_seller_certification_reminders')) {
        return { rowCount: 1, rows: [{ id: 'cert-reminder-1' }] };
      }
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const pool = {
    connect: async () => client,
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes('UPDATE teko_seller_certification_subscriptions')) {
        return { rowCount: 1, rows: [{ shop_id: 'old-shop' }] };
      }
      if (sql.includes('SELECT subscription.id AS subscription_id')) {
        return {
          rowCount: 1,
          rows: [{
            subscription_id: 'certsub-1',
            owner_id: 'seller-1',
            shop_id: 'shop-1',
            shop_name: 'Atelier',
            days_before: 2,
            expires_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
          }],
        };
      }
      if (sql.includes('SELECT token')) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [] };
    },
  };

  const summary = await runCertificationReminders(pool);
  assert.deepEqual(summary, { expired: 1, remindersCreated: 1, pushSent: 0, pushPending: 1, pushFailed: 0 });
  assert.ok(queries.some((sql) => sql.includes('INSERT INTO teko_notifications')));
  assert.ok(queries.some((sql) => sql.includes('No enabled Expo push token')));
});

test('Expo push sender accepts successful notification tickets', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    const messages = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: messages.map(() => ({ status: 'ok' })) }),
    };
  };
  try {
    const result = await sendExpoPushMessages(
      ['ExpoPushToken[device-token-1234]'],
      { title: 'Rappel', body: 'Deux jours', data: { type: 'certification_expiry' } },
    );
    assert.deepEqual(result, { accepted: 1, errors: [] });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('seller menus preserve existing shop navigation', async () => {
  const [shared, finance, settings] = await Promise.all([
    readFile(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8'),
  ]);
  assert.match(shared, /'Localisations', 'SellerLocations'/);
  assert.doesNotMatch(shared, /'Tous les outils'/);
  assert.doesNotMatch(finance, /Localisations de la boutique/);
  assert.doesNotMatch(settings, /Tous les outils vendeur/);
  assert.match(shared, /'Paramètres', 'Settings'/);
  assert.match(finance, /\['Localisations', 'location-outline', 'SellerLocations'\]/);
});
