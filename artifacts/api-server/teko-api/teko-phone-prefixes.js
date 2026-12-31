const TOGO_PREFIXES_BY_OPERATOR = {
  mixx: ['70', '71', '73', '90', '93'],
  moov: ['79', '96', '99'],
};

function toTogoNationalDigits(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('228') && digits.length > 8) digits = digits.slice(3);
  return digits;
}

function getTogoPaymentPhonePrefixError(phone, operatorId) {
  const operator = String(operatorId || '').trim().toLowerCase();
  const prefixes = TOGO_PREFIXES_BY_OPERATOR[operator];
  if (!prefixes) return '';

  const digits = toTogoNationalDigits(phone);
  if (digits.length < 2 || prefixes.includes(digits.slice(0, 2))) return '';
  return operator === 'mixx'
    ? 'Veuillez saisir un numéro de téléphone commençant par 70, 71, 73, 90 ou 93.'
    : 'Veuillez saisir un numéro de téléphone commençant par 79, 96 ou 99.';
}

module.exports = { getTogoPaymentPhonePrefixError };
