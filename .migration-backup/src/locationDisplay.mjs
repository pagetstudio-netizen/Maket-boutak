const COORDINATE_ONLY_LABEL = /^(?:GPS\s*:?\s*)?[-+]?\d+(?:[.,]\d+)?\s*[,;]\s*[-+]?\d+(?:[.,]\d+)?$/i;

function cleanPart(value) {
  if (typeof value !== 'string') return '';
  const part = value.trim().replace(/\s+/g, ' ');
  return COORDINATE_ONLY_LABEL.test(part) ? '' : part;
}

export function formatReverseGeocodeAddress(place) {
  if (!place || typeof place !== 'object') return '';

  const city = cleanPart(place.city);
  const localityParts = city
    ? [cleanPart(place.district), city]
    : [cleanPart(place.district), cleanPart(place.subregion), cleanPart(place.region), cleanPart(place.country)];
  const uniqueParts = [];
  const seen = new Set();
  for (const part of localityParts) {
    const key = part.toLocaleLowerCase('fr');
    if (part && !seen.has(key)) {
      seen.add(key);
      uniqueParts.push(part);
    }
  }
  return uniqueParts.join(', ');
}

export function getReadableAddressLabel(value) {
  const label = cleanPart(value);
  return label && !/^GPS\b/i.test(label) ? label : '';
}

export function formatShopLocations(locations, fallback = '') {
  const labels = (Array.isArray(locations) ? locations : [])
    .map((location) => [location?.address, location?.place, location?.region]
      .map(getReadableAddressLabel)
      .filter(Boolean))
    .map((parts) => {
      const seen = new Set();
      return parts.filter((part) => {
        const key = part.toLocaleLowerCase('fr');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).join(', ');
    })
    .filter(Boolean);
  return labels.join(' · ') || getReadableAddressLabel(fallback);
}
