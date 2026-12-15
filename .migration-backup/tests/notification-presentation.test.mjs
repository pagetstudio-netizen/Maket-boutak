import assert from 'node:assert/strict';
import test from 'node:test';
import { formatNotificationTimestamp } from '../src/notificationPresentation.mjs';

test('notification cards format recent timestamps for display', () => {
  const now = new Date('2026-12-14T12:00:00.000Z');
  assert.equal(formatNotificationTimestamp('2026-12-14T11:59:30.000Z', now), 'À l’instant');
  assert.equal(formatNotificationTimestamp('2026-12-14T11:50:00.000Z', now), '10 min');
  assert.equal(formatNotificationTimestamp('2026-12-14T10:00:00.000Z', now), '2 h');
  assert.equal(formatNotificationTimestamp('not-a-date', now), 'Récemment');
});
