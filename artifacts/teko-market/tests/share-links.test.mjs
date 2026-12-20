import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildShopShareUrl } from '../src/shareLinkUrls.mjs';

describe('shop share links', () => {
  it('builds the stable HTTPS deep link for a shop', () => {
    assert.equal(
      buildShopShareUrl('shop-abc_123', 'share.myteko.africa'),
      'https://share.myteko.africa/boutique/shop-abc_123?source=share',
    );
  });

  it('rejects empty or malformed shop identifiers and domains', () => {
    assert.throws(() => buildShopShareUrl('', 'share.myteko.africa'));
    assert.throws(() => buildShopShareUrl('shop-1', 'https://share.myteko.africa'));
  });
});
