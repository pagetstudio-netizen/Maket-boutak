import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveUpdateStoreTarget } from '../src/updateStoreTarget.mjs';

test('iOS update links open only after an administrator marks the App Store release deployed', () => {
  const policy = { storeUrl: 'https://apps.apple.com/app/teko/id123456789' };
  assert.deepEqual(resolveUpdateStoreTarget(policy, 'ios'), { status: 'ios-not-deployed' });
  assert.deepEqual(
    resolveUpdateStoreTarget({ ...policy, iosAppStoreDeployed: true }, 'ios'),
    { status: 'ready', url: policy.storeUrl },
  );
});

test('iOS deployment and store link are both required, while Android only needs its Play Store link', () => {
  assert.deepEqual(
    resolveUpdateStoreTarget({ iosAppStoreDeployed: true }, 'ios'),
    { status: 'ios-link-missing' },
  );
  assert.deepEqual(resolveUpdateStoreTarget({}, 'android'), { status: 'android-link-missing' });
  assert.deepEqual(
    resolveUpdateStoreTarget({ storeUrl: 'https://play.google.com/store/apps/details?id=tg.teko.app' }, 'android'),
    { status: 'ready', url: 'https://play.google.com/store/apps/details?id=tg.teko.app' },
  );
});
