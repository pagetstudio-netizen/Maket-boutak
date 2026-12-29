import { TOGO_LOCALITIES } from './togoLocalities.mjs';

export { TOGO_LOCALITIES };

export const TOGO_REGIONS = [
  'Maritime',
  'Plateaux',
  'Centrale',
  'Kara',
  'Savanes',
];

const localityKeys = new Set(TOGO_LOCALITIES.map((name) => normalizeSearch(name)));

export function normalizeSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .trim();
}

export function createEmptyDeliveryAddress(phone = '') {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('228') && digits.length > 8) digits = digits.slice(3);
  return {
    id: '',
    country: 'Togo',
    countryCode: 'TG',
    firstName: '',
    lastName: '',
    phone: digits.slice(0, 8),
    region: '',
    city: '',
    addressLine1: '',
    coordinates: null,
    isDefault: false,
  };
}

export function normalizeDeliveryAddress(input = {}) {
  const empty = createEmptyDeliveryAddress();
  let phone = String(input.phone || '').replace(/\D/g, '');
  if (phone.startsWith('228') && phone.length > 8) phone = phone.slice(3);
  const addressLines = [input.addressLine1, input.addressLine2]
    .map((line) => String(line || '').trim())
    .filter(Boolean);
  return {
    ...empty,
    id: String(input.id || '').trim(),
    firstName: String(input.firstName || '').trim(),
    lastName: String(input.lastName || '').trim(),
    phone: phone.slice(0, 8),
    region: String(input.region || '').trim(),
    city: String(input.city || '').trim(),
    addressLine1: addressLines.join(', '),
    coordinates: input.coordinates
      && Number.isFinite(Number(input.coordinates.latitude))
      && Number.isFinite(Number(input.coordinates.longitude))
      ? {
        latitude: Number(input.coordinates.latitude),
        longitude: Number(input.coordinates.longitude),
      }
      : null,
    isDefault: input.isDefault === true,
  };
}

export function validateDeliveryAddress(input = {}) {
  const address = normalizeDeliveryAddress(input);
  if (!address.firstName) return 'Saisissez le prénom du destinataire.';
  if (!address.lastName) return 'Saisissez le nom de famille du destinataire.';
  if (!/^\d{8}$/.test(address.phone)) return 'Saisissez un numéro togolais valide de 8 chiffres.';
  if (!TOGO_REGIONS.includes(address.region)) return 'Sélectionnez une région.';
  if (!localityKeys.has(normalizeSearch(address.city))) return 'Sélectionnez une ville ou un village du Togo.';
  if (!address.addressLine1) return 'Saisissez l’adresse complète.';
  return '';
}

export function getDefaultDeliveryAddress(addresses = []) {
  const list = Array.isArray(addresses) ? addresses : [];
  return list.find((address) => address?.isDefault) || list[0] || null;
}

export function deliveryAddressListsMatch(requested, saved) {
  if (!Array.isArray(requested) || !Array.isArray(saved) || requested.length !== saved.length) return false;
  const savedById = new Map(saved.map((address) => [String(address?.id || ''), address]));
  if (savedById.size !== saved.length || savedById.has('')) return false;
  return requested.every((address) => {
    const expected = normalizeDeliveryAddress(address);
    const persisted = savedById.get(expected.id);
    return Boolean(expected.id)
      && Boolean(persisted)
      && JSON.stringify(normalizeDeliveryAddress(persisted)) === JSON.stringify(expected);
  });
}

export function formatDeliveryAddressForDisplay(input = {}) {
  const address = normalizeDeliveryAddress(input);
  return [
    [address.firstName, address.lastName].filter(Boolean).join(' '),
    address.addressLine1,
    address.city,
    address.region,
    'Togo',
  ].filter(Boolean).join(', ');
}

export function formatDeliveryAddressForOrder(input = {}) {
  const address = normalizeDeliveryAddress(input);
  return formatDeliveryAddressForDisplay(address);
}

export function createDeliveryAddressId() {
  return `delivery-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
