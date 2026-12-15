import { isVerifiedPayment, sellerNetAmount } from './sellerLedger.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;

const COUNTRY_DIRECTORY = [
  { code: 'TG', name: 'Togo', flag: '🇹🇬', aliases: ['togo'] },
  { code: 'BJ', name: 'Bénin', flag: '🇧🇯', aliases: ['benin', 'bénin'] },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', aliases: ['ghana'] },
  { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', aliases: ['burkina faso'] },
  { code: 'CI', name: 'Côte d’Ivoire', flag: '🇨🇮', aliases: ['cote divoire', 'côte d’ivoire', 'côte d\'ivoire'] },
  { code: 'NE', name: 'Niger', flag: '🇳🇪', aliases: ['niger'] },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', aliases: ['nigeria'] },
  { code: 'SN', name: 'Sénégal', flag: '🇸🇳', aliases: ['senegal', 'sénégal'] },
];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function endOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function parseAnalyticsDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const french = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (french) {
    const parsed = new Date(Number(french[3]), Number(french[2]) - 1, Number(french[1]));
    return parsed.getFullYear() === Number(french[3])
      && parsed.getMonth() === Number(french[2]) - 1
      && parsed.getDate() === Number(french[1])
      ? parsed
      : null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseAnalyticsDateInput(value) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

function orderDate(order) {
  return parseAnalyticsDate(order?.createdAt || order?.date);
}

function isCancelled(order) {
  return String(order?.status || '').toLocaleLowerCase('fr').includes('annul');
}

function normalizeCountry(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  const normalized = value.toLocaleLowerCase('fr');
  const match = COUNTRY_DIRECTORY.find((country) => (
    country.code.toLocaleLowerCase('fr') === normalized
    || country.name.toLocaleLowerCase('fr') === normalized
    || country.aliases.includes(normalized)
  ));
  return match || { code: normalized.toUpperCase(), name: value, flag: null };
}

function orderCountry(order) {
  const value = order?.country
    || order?.countryName
    || order?.countryCode
    || order?.deliveryCountry
    || order?.delivery?.country
    || order?.shippingAddress?.country
    || order?.location?.country;
  return normalizeCountry(value);
}

function orderMatchesFilter(order, filter) {
  if (filter === 'paid') return !isCancelled(order) && isVerifiedPayment(order);
  if (filter === 'pending') return !isCancelled(order) && !isVerifiedPayment(order);
  if (filter === 'cancelled') return isCancelled(order);
  return true;
}

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function chartBuckets(start, end) {
  const first = startOfDay(start);
  const last = startOfDay(end);
  const dayCount = Math.max(1, Math.floor((last.getTime() - first.getTime()) / DAY_MS) + 1);
  const unit = dayCount <= 31 ? 'day' : dayCount <= 365 ? 'week' : 'month';
  const buckets = [];

  if (unit === 'day') {
    for (let index = 0; index < dayCount; index += 1) {
      const date = new Date(first);
      date.setDate(first.getDate() + index);
      buckets.push({ key: localDateKey(date), date, value: 0 });
    }
  } else if (unit === 'week') {
    for (let index = 0; index < dayCount; index += 7) {
      const date = new Date(first);
      date.setDate(first.getDate() + index);
      buckets.push({ key: `week-${index}`, date, value: 0 });
    }
  } else {
    const date = new Date(first.getFullYear(), first.getMonth(), 1);
    while (date <= last) {
      buckets.push({ key: `${date.getFullYear()}-${date.getMonth()}`, date: new Date(date), value: 0 });
      date.setMonth(date.getMonth() + 1);
    }
  }
  return { buckets, unit, first };
}

function bucketForDate(date, buckets, unit, first) {
  if (unit === 'day') return buckets.find((bucket) => bucket.key === localDateKey(date));
  if (unit === 'week') {
    const offset = Math.floor((startOfDay(date).getTime() - first.getTime()) / DAY_MS);
    const index = Math.floor(offset / 7);
    return buckets[index];
  }
  return buckets.find((bucket) => (
    bucket.date.getFullYear() === date.getFullYear()
    && bucket.date.getMonth() === date.getMonth()
  ));
}

export function getSellerAnalyticsRange(period, now = new Date(), customStart = '', customEnd = '') {
  const today = startOfDay(now);
  if (period === 'custom') {
    const start = parseAnalyticsDateInput(customStart);
    const end = parseAnalyticsDateInput(customEnd);
    if (!start || !end) return { valid: false, error: 'Saisissez les deux dates au format AAAA-MM-JJ.' };
    if (start > end) return { valid: false, error: 'La date de début doit précéder la date de fin.' };
    return { valid: true, start: startOfDay(start), end: endOfDay(end) };
  }
  if (period === 'today') return { valid: true, start: today, end: endOfDay(today) };
  const days = period === '30days' ? 30 : period === '90days' ? 90 : 7;
  const start = new Date(today);
  start.setDate(today.getDate() - days + 1);
  return { valid: true, start, end: endOfDay(today) };
}

export function getSellerAnalytics({
  orders = [],
  products = [],
  ads = [],
  range,
  orderFilter = 'all',
} = {}) {
  if (!range?.valid || !(range.start instanceof Date) || !(range.end instanceof Date)) {
    return {
      productCount: products.length,
      orderCount: 0,
      orderVolume: 0,
      activeAdCount: ads.length,
      revenue: 0,
      revenueOrderCount: 0,
      revenueSeries: [],
      revenueBucketUnit: 'day',
      countries: [],
      filteredOrders: [],
      visitorCount: null,
      estimatedProfit: null,
    };
  }

  const rangedOrders = orders.filter((order) => {
    const date = orderDate(order);
    return date && date >= range.start && date <= range.end && orderMatchesFilter(order, orderFilter);
  });
  const nonCancelled = rangedOrders.filter((order) => !isCancelled(order));
  const revenueOrders = nonCancelled.filter(isVerifiedPayment);
  const { buckets, unit, first } = chartBuckets(range.start, range.end);
  revenueOrders.forEach((order) => {
    const date = orderDate(order);
    const bucket = date && bucketForDate(date, buckets, unit, first);
    if (bucket) bucket.value += sellerNetAmount(order);
  });

  const countryCounts = new Map();
  rangedOrders.forEach((order) => {
    const country = orderCountry(order);
    if (!country) return;
    const existing = countryCounts.get(country.code);
    if (existing) existing.count += 1;
    else countryCounts.set(country.code, { ...country, count: 1 });
  });

  return {
    productCount: products.length,
    orderCount: rangedOrders.length,
    orderVolume: nonCancelled.reduce((total, order) => total + (Number(order.sellerAmount) || 0), 0),
    activeAdCount: ads.length,
    revenue: revenueOrders.reduce((total, order) => total + sellerNetAmount(order), 0),
    revenueOrderCount: revenueOrders.length,
    revenueSeries: buckets,
    revenueBucketUnit: unit,
    countries: [...countryCounts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr')).slice(0, 5),
    filteredOrders: rangedOrders,
    visitorCount: null,
    estimatedProfit: null,
  };
}
