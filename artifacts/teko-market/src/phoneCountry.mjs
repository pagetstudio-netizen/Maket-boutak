export const WEST_AFRICA_COUNTRIES = [
  { iso2: 'TG', name: 'Togo', dialCode: '+228' },
  { iso2: 'BJ', name: 'Bénin', dialCode: '+229' },
  { iso2: 'BF', name: 'Burkina Faso', dialCode: '+226' },
  { iso2: 'CV', name: 'Cap-Vert', dialCode: '+238' },
  { iso2: 'CI', name: "Côte d’Ivoire", dialCode: '+225' },
  { iso2: 'GM', name: 'Gambie', dialCode: '+220' },
  { iso2: 'GH', name: 'Ghana', dialCode: '+233', trunkPrefix: true },
  { iso2: 'GN', name: 'Guinée', dialCode: '+224' },
  { iso2: 'GW', name: 'Guinée-Bissau', dialCode: '+245' },
  { iso2: 'LR', name: 'Libéria', dialCode: '+231' },
  { iso2: 'ML', name: 'Mali', dialCode: '+223' },
  { iso2: 'MR', name: 'Mauritanie', dialCode: '+222' },
  { iso2: 'NE', name: 'Niger', dialCode: '+227' },
  { iso2: 'NG', name: 'Nigéria', dialCode: '+234', trunkPrefix: true },
  { iso2: 'SN', name: 'Sénégal', dialCode: '+221' },
  { iso2: 'SL', name: 'Sierra Leone', dialCode: '+232', trunkPrefix: true },
];

export const DEFAULT_PHONE_COUNTRY = WEST_AFRICA_COUNTRIES[0];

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

  const callingCode = country.dialCode.replace(/\D/g, '');
  const fullDigits = `${callingCode}${nationalDigits}`;
  if (nationalDigits.length < 7 || fullDigits.length > 15) return null;
  return `+${fullDigits}`;
}
