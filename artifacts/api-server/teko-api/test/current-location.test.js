const test = require('node:test');
const assert = require('node:assert/strict');
const {
  currentLocationAlertLabel,
  normalizeCurrentLocation,
  persistCurrentLocation,
} = require('../teko-current-location');

test('current location accepts bounded coordinates and only coarse place labels', () => {
  const location = normalizeCurrentLocation({
    latitude: 6.1725,
    longitude: 1.2314,
    accuracyMeters: 24.6,
    city: 'Lomé',
    region: 'Maritime',
    country: 'Togo',
    street: 'private street data',
  });

  assert.deepEqual(location, {
    latitude: 6.1725,
    longitude: 1.2314,
    accuracyMeters: 24.6,
    city: 'Lomé',
    region: 'Maritime',
    country: 'Togo',
  });
  assert.equal(currentLocationAlertLabel(location), 'Lomé, Maritime, Togo');
});

test('current location rejects invalid coordinates and unreasonable accuracy', () => {
  assert.equal(normalizeCurrentLocation({ latitude: 91, longitude: 1 }), null);
  assert.equal(normalizeCurrentLocation({ latitude: 1, longitude: 181 }), null);
  assert.equal(normalizeCurrentLocation({ latitude: 1, longitude: 2, accuracyMeters: 100_001 }), null);
  assert.equal(normalizeCurrentLocation({ latitude: null, longitude: 2 }), null);
  assert.equal(currentLocationAlertLabel({ latitude: 1, longitude: 2 }), null);
});

test('persisting a location overwrites only the account current-position fields', async () => {
  let captured = null;
  const savedAt = '2026-12-24T10:00:00.000Z';
  const queryable = {
    async query(sql, params) {
      captured = { sql, params };
      return { rows: [{ current_location_updated_at: savedAt }] };
    },
  };

  const updatedAt = await persistCurrentLocation(queryable, 'account-7', {
    latitude: 6.1725,
    longitude: 1.2314,
    accuracyMeters: 25,
    city: 'Lomé',
    region: 'Maritime',
    country: 'Togo',
  });

  assert.equal(updatedAt, savedAt);
  assert.match(captured.sql, /UPDATE teko_users/);
  assert.match(captured.sql, /current_location_updated_at = now\(\)/);
  assert.doesNotMatch(captured.sql, /teko_device_events/);
  assert.deepEqual(captured.params, ['account-7', 6.1725, 1.2314, 25, 'Lomé', 'Maritime', 'Togo']);
});

test('invalid locations are ignored without writing to the database', async () => {
  let queryCount = 0;
  const queryable = { async query() { queryCount += 1; return { rows: [] }; } };

  assert.equal(await persistCurrentLocation(queryable, 'account-7', { latitude: 100, longitude: 2 }), null);
  assert.equal(await persistCurrentLocation(queryable, null, { latitude: 1, longitude: 2 }), null);
  assert.equal(queryCount, 0);
});
