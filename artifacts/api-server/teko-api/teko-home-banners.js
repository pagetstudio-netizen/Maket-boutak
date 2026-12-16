const HOME_BANNER_ACTION_TYPES = new Set([
  'none',
  'product',
  'shop',
  'category',
  'promotion',
  'page',
  'external',
  'internal',
]);
const INTERNAL_DESTINATIONS = new Set([
  'Accueil',
  'Market',
  'Cart',
  'Commandes',
  'Profil',
  'Favoris',
  'Support',
]);
const MAX_BANNER_IMAGE_BYTES = 5 * 1024 * 1024;

function bannerError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function nullableDate(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw bannerError(400, 'INVALID_BANNER_SCHEDULE', `The ${label} date is invalid.`);
  }
  return date.toISOString();
}

function normalizeHomeBannerInput(input, current = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw bannerError(400, 'INVALID_HOME_BANNER', 'A banner configuration is required.');
  }
  const merged = { ...current, ...input };
  const title = String(merged.title || '').trim();
  const description = String(merged.description || '').trim();
  const imageAssetId = String(merged.imageAssetId || '').trim();
  const sortOrder = Number(merged.sortOrder ?? 0);
  const isActive = merged.isActive === true;
  const startsAt = nullableDate(merged.startsAt, 'start');
  const endsAt = nullableDate(merged.endsAt, 'end');
  const clickable = merged.clickable === true;
  let actionType = String(merged.actionType || 'none');
  let actionTarget = String(merged.actionTarget || '').trim();

  if (title.length < 1 || title.length > 120) {
    throw bannerError(400, 'INVALID_BANNER_TITLE', 'The banner title must contain 1 to 120 characters.');
  }
  if (description.length > 500) {
    throw bannerError(400, 'INVALID_BANNER_DESCRIPTION', 'The banner description cannot exceed 500 characters.');
  }
  if (!/^media-[A-Za-z0-9-]{16,100}$/.test(imageAssetId)) {
    throw bannerError(400, 'INVALID_BANNER_IMAGE', 'Select a valid uploaded banner image.');
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
    throw bannerError(400, 'INVALID_BANNER_POSITION', 'The banner position is invalid.');
  }
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    throw bannerError(400, 'INVALID_BANNER_SCHEDULE', 'The end date must be after the start date.');
  }

  if (!clickable) {
    actionType = 'none';
    actionTarget = '';
  } else {
    if (!HOME_BANNER_ACTION_TYPES.has(actionType) || actionType === 'none') {
      throw bannerError(400, 'INVALID_BANNER_ACTION', 'Choose a supported banner action.');
    }
    if ((actionType !== 'promotion' && !actionTarget) || actionTarget.length > 2048) {
      throw bannerError(400, 'INVALID_BANNER_ACTION_TARGET', 'The selected action needs a valid destination.');
    }
    if (actionType === 'external') {
      let targetUrl;
      try {
        targetUrl = new URL(actionTarget);
      } catch {
        throw bannerError(400, 'INVALID_BANNER_EXTERNAL_URL', 'Enter a valid HTTPS link.');
      }
      if (targetUrl.protocol !== 'https:' || targetUrl.username || targetUrl.password) {
        throw bannerError(400, 'INVALID_BANNER_EXTERNAL_URL', 'Only secure HTTPS links without credentials are allowed.');
      }
      actionTarget = targetUrl.toString();
    } else if (actionType === 'page' || actionType === 'internal') {
      if (!INTERNAL_DESTINATIONS.has(actionTarget)) {
        throw bannerError(400, 'INVALID_BANNER_INTERNAL_DESTINATION', 'Choose a supported TEKO page.');
      }
    }
  }

  return {
    title,
    description,
    imageAssetId,
    sortOrder,
    isActive,
    startsAt,
    endsAt,
    clickable,
    actionType,
    actionTarget,
  };
}

function homeBannerFromRow(row, { now = new Date() } = {}) {
  const start = row.starts_at ? new Date(row.starts_at) : null;
  const end = row.ends_at ? new Date(row.ends_at) : null;
  const enabled = row.is_active === true;
  const status = !enabled
    ? 'disabled'
    : start && start > now
      ? 'scheduled'
      : end && end <= now
        ? 'expired'
        : 'active';
  const impressions = Number(row.impressions || 0);
  const clicks = Number(row.clicks || 0);
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    imageAssetId: row.image_asset_id,
    imageUrl: row.image_url,
    sortOrder: Number(row.sort_order),
    isActive: enabled,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    clickable: row.clickable === true,
    actionType: row.action_type,
    actionTarget: row.action_target || '',
    status,
    impressions,
    clicks,
    ctr: impressions ? Math.round((clicks / impressions) * 10000) / 100 : 0,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listHomeBanners(pool, { publicOnly = false, now = new Date() } = {}) {
  const result = await pool.query(
    `SELECT b.id, b.title, b.description, b.image_asset_id, m.public_url AS image_url,
            b.sort_order, b.is_active, b.starts_at, b.ends_at, b.clickable,
            b.action_type, b.action_target, b.published_at, b.created_at, b.updated_at,
            COALESCE(sum(s.impressions), 0)::bigint AS impressions,
            COALESCE(sum(s.clicks), 0)::bigint AS clicks
       FROM teko_home_banners b
       JOIN teko_media_assets m ON m.id = b.image_asset_id
       LEFT JOIN teko_home_banner_daily_stats s ON s.banner_id = b.id
      WHERE ($1::boolean = false
         OR (b.is_active = true
             AND (b.starts_at IS NULL OR b.starts_at <= $2::timestamptz)
             AND (b.ends_at IS NULL OR b.ends_at > $2::timestamptz)))
        AND ($1::boolean = false OR (
        b.action_type IN ('none', 'promotion', 'page', 'internal', 'external')
        OR (b.action_type = 'product' AND EXISTS (
          SELECT 1 FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
           WHERE p.id = b.action_target AND p.status = 'published'
             AND s.status = 'published' AND s.visibility <> 'private'
        ))
        OR (b.action_type = 'shop' AND EXISTS (
          SELECT 1 FROM teko_shops s
           WHERE s.id = b.action_target AND s.status = 'published' AND s.visibility <> 'private'
        ))
        OR (b.action_type = 'category' AND EXISTS (
          SELECT 1 FROM teko_products p JOIN teko_shops s ON s.id = p.shop_id
           WHERE p.category = b.action_target AND p.status = 'published'
             AND s.status = 'published' AND s.visibility <> 'private'
        ))
      ))
      GROUP BY b.id, m.public_url
      ORDER BY b.sort_order ASC, b.created_at ASC`,
    [publicOnly, now.toISOString()],
  );
  const items = result.rows.map((row) => homeBannerFromRow(row, { now }));
  const totals = items.reduce((summary, item) => ({
    impressions: summary.impressions + item.impressions,
    clicks: summary.clicks + item.clicks,
  }), { impressions: 0, clicks: 0 });
  return {
    items,
    totals: {
      ...totals,
      ctr: totals.impressions ? Math.round((totals.clicks / totals.impressions) * 10000) / 100 : 0,
    },
  };
}

async function hasConfiguredHomeBanners(pool) {
  const result = await pool.query(
    `SELECT EXISTS (SELECT 1 FROM teko_home_banners) AS has_rows,
            EXISTS (
              SELECT 1 FROM teko_audit_events WHERE entity_type = 'home_banner'
            ) AS has_admin_history`,
  );
  const row = result.rows[0] || {};
  return row.has_rows === true || row.has_admin_history === true;
}

module.exports = {
  HOME_BANNER_ACTION_TYPES,
  INTERNAL_DESTINATIONS,
  MAX_BANNER_IMAGE_BYTES,
  bannerError,
  hasConfiguredHomeBanners,
  homeBannerFromRow,
  listHomeBanners,
  normalizeHomeBannerInput,
};
