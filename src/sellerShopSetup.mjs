export const SHOP_SETUP_STEPS = [
  { title: 'Votre boutique', subtitle: 'Choisissez son nom et présentez votre activité.', icon: 'storefront-outline' },
  { title: 'Vos catégories', subtitle: 'Indiquez ce que vous vendez.', icon: 'grid-outline' },
  { title: 'Votre thème', subtitle: 'Donnez une identité visuelle à votre boutique.', icon: 'color-palette-outline' },
  { title: 'Votre bannière et votre logo', subtitle: 'Choisissez l’image de fond et le symbole de votre boutique.', icon: 'image-outline' },
  { title: 'Vos zones', subtitle: 'Sélectionnez les localités où vous livrez.', icon: 'location-outline' },
  { title: 'Vos tarifs', subtitle: 'Définissez vos frais de livraison par zone.', icon: 'cash-outline' },
  { title: 'Récapitulatif', subtitle: 'Vérifiez et enregistrez votre boutique.', icon: 'checkmark-circle-outline' },
];

export const SHOP_THEMES = [
  {
    id: 'teko',
    name: 'TEKO',
    description: 'Naturel et affirmé',
    primaryColor: '#19352B',
    accentColor: '#E95F00',
    backgroundColor: '#F7F9FB',
  },
  {
    id: 'atelier',
    name: 'Atelier',
    description: 'Chaleureux et artisanal',
    primaryColor: '#9B4033',
    accentColor: '#DFA86A',
    backgroundColor: '#FCF5ED',
  },
  {
    id: 'lagune',
    name: 'Lagune',
    description: 'Frais et lumineux',
    primaryColor: '#176E7A',
    accentColor: '#41AAB5',
    backgroundColor: '#F0F8F8',
  },
  {
    id: 'soleil',
    name: 'Soleil',
    description: 'Chaud et accueillant',
    primaryColor: '#9A5812',
    accentColor: '#E5AD35',
    backgroundColor: '#FFF8EB',
  },
  {
    id: 'noir',
    name: 'Noir',
    description: 'Sobre et contrasté',
    primaryColor: '#20232A',
    accentColor: '#276EF1',
    backgroundColor: '#F3F4F6',
  },
];

// Suggestions to make the delivery-area step useful for shops based in Togo.
export const SHOP_DELIVERY_CITIES = [
  'Lomé',
  'Aného',
  'Vogan',
  'Tabligbo',
  'Tsévié',
  'Kpalimé',
  'Atakpamé',
  'Sotouboua',
  'Sokodé',
  'Bassar',
  'Tchamba',
  'Kara',
  'Niamtougou',
  'Kandé',
  'Mango',
  'Dapaong',
];

export function areShopDeliveryRatesValid(rates = []) {
  return (Array.isArray(rates) ? rates : []).every((rate) => {
    const area = String(rate?.area || '').trim();
    const amount = String(rate?.amount ?? '').trim();
    if (!area && !amount) return true;
    if (!area || !/^\d+$/.test(amount)) return false;
    return Number.isSafeInteger(Number(amount)) && Number(amount) >= 0;
  });
}

export function normalizeShopDeliveryAreas(areas, rates = []) {
  const source = Array.isArray(areas)
    ? areas
    : (Array.isArray(rates) ? rates.map((rate) => rate?.area) : []);
  return [...new Set(source
    .filter((area) => typeof area === 'string' && area.trim())
    .map((area) => area.trim()))];
}

export function normalizeShopDeliveryRateRows(rates = []) {
  return (Array.isArray(rates) ? rates : [])
    .filter((rate) => rate && typeof rate.area === 'string' && rate.area.trim())
    .map((rate) => ({ ...rate, area: rate.area.trim(), amount: String(rate.amount ?? '') }));
}

export function toggleShopDeliveryAreaSelection(areas, rates, area) {
  const selectedAreas = normalizeShopDeliveryAreas(areas);
  if (typeof area !== 'string' || !area.trim()) {
    return { areas: selectedAreas, rates: normalizeShopDeliveryRateRows(rates) };
  }
  const selectedArea = area.trim();
  const nextAreas = selectedAreas.includes(selectedArea)
    ? selectedAreas.filter((item) => item !== selectedArea)
    : [...selectedAreas, selectedArea];
  return {
    areas: nextAreas,
    rates: normalizeShopDeliveryRateRows(rates).filter((rate) => nextAreas.includes(rate.area)),
  };
}

export function prepareShopDeliveryRates(areas, rates) {
  const safeRates = normalizeShopDeliveryRateRows(rates);
  return normalizeShopDeliveryAreas(areas).map((area) => (
    safeRates.find((rate) => rate.area === area) || { area, amount: '' }
  ));
}

export function normalizeShopDeliveryRates(rates = []) {
  return (Array.isArray(rates) ? rates : [])
    .filter((rate) => String(rate?.area || '').trim() && String(rate?.amount ?? '').trim())
    .map((rate) => ({ area: String(rate.area).trim(), amount: Number(rate.amount) }));
}

export function getShopDeliveryDisplayInfo(shop) {
  const rates = normalizeShopDeliveryRates(shop?.deliveryRates);
  const areas = [...new Set([
    ...normalizeShopDeliveryAreas(shop?.deliveryAreas),
    ...normalizeShopDeliveryAreas(undefined, rates),
  ])];
  return { areas, rates };
}
