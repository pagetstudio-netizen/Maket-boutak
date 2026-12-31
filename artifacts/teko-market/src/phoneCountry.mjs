export const WEST_AFRICA_COUNTRIES = [
  { iso2: 'TG', name: 'Togo', dialCode: '+228' },
  { iso2: 'BJ', name: 'Bénin', dialCode: '+229' },
  { iso2: 'CI', name: "Côte d’Ivoire", dialCode: '+225' },
  { iso2: 'BF', name: 'Burkina Faso', dialCode: '+226' },
  { iso2: 'ML', name: 'Mali', dialCode: '+223' },
  { iso2: 'SN', name: 'Sénégal', dialCode: '+221' },
];

export const DEFAULT_PHONE_COUNTRY = WEST_AFRICA_COUNTRIES[0];

export const TOGO_MOBILE_PREFIXES = {
  mixx: ['70', '71', '73', '90', '93'],
  moov: ['79', '96', '99'],
};

function toTogoNationalDigits(input) {
  let digits = String(input || '').replace(/\D/g, '');
  if (digits.startsWith('228') && digits.length > 8) digits = digits.slice(3);
  return digits;
}

export function getTogoPhonePrefixError(input, operatorId = '') {
  const digits = toTogoNationalDigits(input);
  if (digits.length < 2) return '';

  const operator = String(operatorId || '').trim().toLowerCase();
  const prefixes = operator === 'mixx'
    ? TOGO_MOBILE_PREFIXES.mixx
    : operator === 'moov'
      ? TOGO_MOBILE_PREFIXES.moov
      : [...TOGO_MOBILE_PREFIXES.mixx, ...TOGO_MOBILE_PREFIXES.moov];
  if (prefixes.includes(digits.slice(0, 2))) return '';

  const formattedPrefixes = [...new Set(prefixes)]
    .sort()
    .join(', ')
    .replace(/, ([^,]+)$/, ' ou $1');
  return `Veuillez saisir un numéro de téléphone commençant par ${formattedPrefixes}.`;
}

export function normalizeCountrySearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatRegistrationPhone(country, input) {
  if (!country || !WEST_AFRICA_COUNTRIES.some((item) => item.iso2 === country.iso2)) return null;
  let nationalDigits = String(input || '').replace(/\D/g, '');
  if (country.trunkPrefix && nationalDigits.startsWith('0')) nationalDigits = nationalDigits.slice(1);
  if (country.iso2 === 'TG' && getTogoPhonePrefixError(nationalDigits)) return null;

  const callingCode = country.dialCode.replace(/\D/g, '');
  const fullDigits = `${callingCode}${nationalDigits}`;
  if (nationalDigits.length < 7 || fullDigits.length > 15) return null;
  return `+${fullDigits}`;
}
