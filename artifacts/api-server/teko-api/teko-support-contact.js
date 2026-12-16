const SUPPORT_CONTACT_SETTING_KEY = 'support_contact';

const DEFAULT_SUPPORT_CONTACT = Object.freeze({
  configurationVersion: 1,
  displayName: 'Service client TEKO',
  whatsappPhone: '+228 73 36 85 44',
  phoneNumber: '+228 73 36 85 44',
  email: 'responsable@teko.tg',
  websiteUrl: '',
  otherContactLabel: '',
  otherContactUrl: '',
  hours: '',
  message: 'Notre équipe TEKO vous répond par les moyens de contact disponibles ci-dessous.',
});

function supportContactError(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}

function readText(value, field, maxLength, { required = false } = {}) {
  const result = String(value ?? '').trim();
  if (result.length > maxLength || (required && !result)) {
    throw supportContactError('INVALID_SUPPORT_CONTACT', `Le champ « ${field} » est invalide.`);
  }
  return result;
}

function validatePhone(value, field) {
  if (!value) return;
  const digits = value.replace(/\D/g, '');
  if (!/^\+?[0-9 ()-]+$/.test(value) || digits.length < 8 || digits.length > 15) {
    throw supportContactError('INVALID_SUPPORT_PHONE', `Le numéro « ${field} » doit contenir entre 8 et 15 chiffres.`);
  }
}

function validateEmail(value) {
  if (value && (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) {
    throw supportContactError('INVALID_SUPPORT_EMAIL', 'Saisissez une adresse e-mail valide ou laissez le champ vide.');
  }
}

function validateWebsite(value, field = 'site web', code = 'INVALID_SUPPORT_WEBSITE') {
  if (!value) return;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw supportContactError(code, `Le lien « ${field} » doit être une URL HTTPS valide.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) {
    throw supportContactError(code, `Le lien « ${field} » doit être une URL HTTPS valide.`);
  }
}

function normalizeSupportContact(input, { nextVersion } = {}) {
  const source = input?.contact && typeof input.contact === 'object' ? input.contact : input;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw supportContactError('INVALID_SUPPORT_CONTACT', 'Les coordonnées du service client sont invalides.');
  }
  const defaults = DEFAULT_SUPPORT_CONTACT;
  const contact = {
    configurationVersion: Number.isSafeInteger(Number(nextVersion)) && Number(nextVersion) > 0
      ? Number(nextVersion)
      : Math.max(1, Number(source.configurationVersion) || defaults.configurationVersion),
    displayName: readText(source.displayName, 'nom du service', 100, { required: true }),
    whatsappPhone: readText(source.whatsappPhone, 'WhatsApp', 40),
    phoneNumber: readText(source.phoneNumber, 'téléphone', 40),
    email: readText(source.email, 'e-mail', 254),
    websiteUrl: readText(source.websiteUrl, 'site web', 2048),
    otherContactLabel: readText(source.otherContactLabel, 'nom du contact supplémentaire', 60),
    otherContactUrl: readText(source.otherContactUrl, 'lien du contact supplémentaire', 2048),
    hours: readText(source.hours, 'horaires', 120),
    message: readText(source.message, 'message', 500),
  };
  validatePhone(contact.whatsappPhone, 'WhatsApp');
  validatePhone(contact.phoneNumber, 'téléphone');
  validateEmail(contact.email);
  validateWebsite(contact.websiteUrl);
  if (Boolean(contact.otherContactLabel) !== Boolean(contact.otherContactUrl)) {
    throw supportContactError('INVALID_SUPPORT_CUSTOM_CONTACT', 'Renseignez le nom et le lien du moyen de contact supplémentaire.');
  }
  validateWebsite(contact.otherContactUrl, 'contact supplémentaire', 'INVALID_SUPPORT_CUSTOM_URL');
  return contact;
}

async function readSupportContact(database, { forUpdate = false } = {}) {
  const result = await database.query(
    `SELECT setting_value, updated_at, updated_by_name
       FROM teko_runtime_settings
      WHERE setting_key = $1
      ${forUpdate ? 'FOR UPDATE' : 'FOR SHARE'}`,
    [SUPPORT_CONTACT_SETTING_KEY],
  );
  const row = result.rows[0];
  if (!row) {
    return { contact: { ...DEFAULT_SUPPORT_CONTACT }, updatedAt: null, updatedByName: null };
  }
  let stored = row.setting_value;
  if (typeof stored === 'string') {
    try { stored = JSON.parse(stored); } catch { stored = null; }
  }
  return {
    contact: normalizeSupportContact({ ...DEFAULT_SUPPORT_CONTACT, ...(stored || {}) }),
    updatedAt: row.updated_at || null,
    updatedByName: row.updated_by_name || null,
  };
}

function publicSupportContact(data) {
  return { contact: normalizeSupportContact(data?.contact || data || DEFAULT_SUPPORT_CONTACT) };
}

module.exports = {
  DEFAULT_SUPPORT_CONTACT,
  SUPPORT_CONTACT_SETTING_KEY,
  normalizeSupportContact,
  publicSupportContact,
  readSupportContact,
};
