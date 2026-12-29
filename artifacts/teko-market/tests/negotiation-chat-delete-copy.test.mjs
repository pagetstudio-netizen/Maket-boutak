import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(
  new URL('../src/screens/NegotiationChatScreen.js', import.meta.url),
  'utf8',
);

test('conversation deletion copy avoids database implementation details', () => {
  const actionStart = source.indexOf('const submitCloseConversation = async');
  const actionEnd = source.indexOf('const submitReport = async', actionStart);
  const deleteAction = source.slice(actionStart, actionEnd);
  const confirmationStart = source.indexOf('<Modal visible={closeConfirmVisible');
  const confirmationEnd = source.indexOf('</Modal>', confirmationStart);
  const confirmation = source.slice(confirmationStart, confirmationEnd);

  assert.match(deleteAction, /La discussion et ses messages ont été supprimés\./);
  assert.match(confirmation, /Tous les messages et propositions de cette discussion seront supprimés\./);
  assert.doesNotMatch(`${deleteAction}\n${confirmation}`, /base de données|database/i);
});
