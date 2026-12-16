const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SUPPORT_CONTACT,
  normalizeSupportContact,
  publicSupportContact,
  readSupportContact,
} = require('../teko-support-contact');

test('support contact defaults preserve the current published TEKO contact details', () => {
  assert.equal(DEFAULT_SUPPORT_CONTACT.whatsappPhone, '+228 73 36 85 44');
  assert.equal(DEFAULT_SUPPORT_CONTACT.phoneNumber, '+228 73 36 85 44');
  assert.equal(DEFAULT_SUPPORT_CONTACT.email, 'responsable@teko.tg');
});

test('support contact validation allows unused channels to be cleared and requires HTTPS websites', () => {
  const contact = normalizeSupportContact({
    ...DEFAULT_SUPPORT_CONTACT,
    whatsappPhone: '',
    phoneNumber: '',
    email: '',
    websiteUrl: 'https://teko.tg/aide',
  }, { nextVersion: 3 });
  assert.equal(contact.configurationVersion, 3);
  assert.equal(contact.whatsappPhone, '');
  assert.equal(contact.email, '');
  assert.equal(contact.websiteUrl, 'https://teko.tg/aide');

  assert.throws(() => normalizeSupportContact({ ...DEFAULT_SUPPORT_CONTACT, websiteUrl: 'http://teko.tg' }), {
    code: 'INVALID_SUPPORT_WEBSITE',
  });
  assert.throws(() => normalizeSupportContact({ ...DEFAULT_SUPPORT_CONTACT, phoneNumber: '123' }), {
    code: 'INVALID_SUPPORT_PHONE',
  });
  assert.throws(() => normalizeSupportContact({ ...DEFAULT_SUPPORT_CONTACT, email: 'not-an-email' }), {
    code: 'INVALID_SUPPORT_EMAIL',
  });
  assert.throws(() => normalizeSupportContact({ ...DEFAULT_SUPPORT_CONTACT, otherContactLabel: 'Telegram' }), {
    code: 'INVALID_SUPPORT_CUSTOM_CONTACT',
  });
  assert.throws(() => normalizeSupportContact({ ...DEFAULT_SUPPORT_CONTACT, otherContactLabel: 'Telegram', otherContactUrl: 'tg://teko' }), {
    code: 'INVALID_SUPPORT_CUSTOM_URL',
  });
});

test('support contact reads existing runtime settings without requiring another table', async () => {
  const empty = await readSupportContact({
    async query() { return { rows: [] }; },
  });
  assert.deepEqual(empty.contact, DEFAULT_SUPPORT_CONTACT);
  assert.equal(empty.updatedAt, null);

  const storedContact = { ...DEFAULT_SUPPORT_CONTACT, email: 'aide@teko.tg', configurationVersion: 2 };
  const saved = await readSupportContact({
    async query(sql, values) {
      assert.match(sql, /teko_runtime_settings/);
      assert.deepEqual(values, ['support_contact']);
      return { rows: [{ setting_value: JSON.stringify(storedContact), updated_at: '2026-12-16T00:00:00Z', updated_by_name: 'Admin' }] };
    },
  });
  assert.equal(saved.contact.email, 'aide@teko.tg');
  assert.equal(saved.updatedByName, 'Admin');
  assert.equal(publicSupportContact(saved).contact.email, 'aide@teko.tg');
});
