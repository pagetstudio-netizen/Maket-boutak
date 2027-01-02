import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createUnpaidOrderReminderMessage,
  getUnpaidBuyerOrders,
  getUnpaidOrderReminderStorageKey,
  isUnpaidOrderReminderDue,
  UNPAID_ORDER_REMINDER_COOLDOWN_MS,
} from '../src/unpaidOrderReminders.mjs';

test('only active unpaid orders belonging to the signed-in buyer get reminders', () => {
  const orders = [
    { id: 'mine', buyerId: 'buyer-1', status: 'En attente', paymentStatus: 'pending' },
    { id: 'other', buyerId: 'buyer-2', status: 'En attente', paymentStatus: 'pending' },
    { id: 'paid', buyerId: 'buyer-1', status: 'En attente', paymentStatus: 'paid' },
    { id: 'cancelled', buyerId: 'buyer-1', status: 'Annulée', paymentStatus: 'pending' },
    { id: 'delivered', buyerId: 'buyer-1', status: 'Livrée', paymentStatus: 'pending' },
  ];

  assert.deepEqual(getUnpaidBuyerOrders(orders, 'buyer-1').map((order) => order.id), ['mine']);
});

test('the same account reminder stays suppressed for 24 hours across launches', () => {
  const now = Date.UTC(2027, 0, 2, 12);

  assert.equal(isUnpaidOrderReminderDue(String(now - UNPAID_ORDER_REMINDER_COOLDOWN_MS + 1), now), false);
  assert.equal(isUnpaidOrderReminderDue(String(now - UNPAID_ORDER_REMINDER_COOLDOWN_MS), now), true);
  assert.equal(isUnpaidOrderReminderDue(null, now), true);
});

test('reminder storage keys are stable per account without exposing its ID', () => {
  const firstKey = getUnpaidOrderReminderStorageKey('buyer-private-id');

  assert.equal(firstKey, getUnpaidOrderReminderStorageKey('buyer-private-id'));
  assert.notEqual(firstKey, getUnpaidOrderReminderStorageKey('another-buyer'));
  assert.equal(firstKey.includes('buyer-private-id'), false);
});

test('reminder text routes one unpaid order directly to its order', () => {
  const reminder = createUnpaidOrderReminderMessage(
    [{ id: 'order-1', reference: 'TEKO-123' }],
    'Amina',
  );

  assert.equal(reminder.data.orderId, 'order-1');
  assert.equal(reminder.data.route, 'Orders');
  assert.match(reminder.body, /TEKO-123/);
});

test('a multi-order reminder opens the orders page without guessing an order', () => {
  const reminder = createUnpaidOrderReminderMessage([{ id: 'one' }, { id: 'two' }], '');

  assert.equal(reminder.data.route, 'Orders');
  assert.equal('orderId' in reminder.data, false);
  assert.match(reminder.title, /2 commandes/);
  assert.match(reminder.body, /Bonjour client/);
});
