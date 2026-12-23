'use strict';

function safeLabel(value, maxLength = 100) {
  const label = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return label ? label.slice(0, maxLength) : null;
}

function normalizeCurrentLocation(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const latitude = Number(value.latitude);
  const longitude = Number(value.longitude);
  if (
    value.latitude == null
    || value.longitude == null
    || !Number.isFinite(latitude)
    || !Number.isFinite(longitude)
    || latitude < -90
    || latitude > 90
    || longitude < -180
    || longitude > 180
  ) {
    return null;
  }

  let accuracyMeters = null;
  if (value.accuracyMeters != null) {
    accuracyMeters = Number(value.accuracyMeters);
    if (!Number.isFinite(accuracyMeters) || accuracyMeters < 0 || accuracyMeters > 100_000) return null;
  }

  return {
    latitude,
    longitude,
    accuracyMeters,
    city: safeLabel(value.city),
    region: safeLabel(value.region),
    country: safeLabel(value.country, 80),
  };
}

function currentLocationAlertLabel(value) {
  const location = normalizeCurrentLocation(value);
  if (!location) return null;
  const label = [location.city, location.region, location.country].filter(Boolean).join(', ');
  return label ? label.slice(0, 180) : null;
}

async function persistCurrentLocation(queryable, userId, value) {
  const location = normalizeCurrentLocation(value);
  if (!location || !userId) return null;

  const result = await queryable.query(
    `UPDATE teko_users
        SET current_location_latitude = $2,
            current_location_longitude = $3,
            current_location_accuracy_m = $4,
            current_location_city = $5,
            current_location_region = $6,
            current_location_country = $7,
            current_location_consent_at = COALESCE(current_location_consent_at, now()),
            current_location_updated_at = now()
      WHERE id = $1
      RETURNING current_location_updated_at`,
    [
      userId,
      location.latitude,
      location.longitude,
      location.accuracyMeters,
      location.city,
      location.region,
      location.country,
    ],
  );
  return result.rows[0]?.current_location_updated_at || null;
}

module.exports = {
  currentLocationAlertLabel,
  normalizeCurrentLocation,
  persistCurrentLocation,
};
