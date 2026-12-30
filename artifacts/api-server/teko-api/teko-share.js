'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_SHARE_CONFIG = Object.freeze({
  enabled: false,
  shareDomain: 'share.myteko.africa',
  googlePlayUrl: '',
  appleAppStoreUrl: '',
  iosAppStoreDeployed: false,
  androidPackageName: 'tg.teko.app',
  androidSha256CertFingerprint: '',
  iosTeamId: '',
  iosBundleId: 'tg.teko.app',
  defaultDestination: '',
});

const SHARE_METRIC_COLUMNS = Object.freeze({
  link_generated: 'links_generated',
  landing_click: 'landing_clicks',
  app_open: 'app_opens',
  google_play_redirect: 'google_play_redirects',
  app_store_redirect: 'app_store_redirects',
});
let shareConfigCache = null;
let shareConfigCacheExpiresAt = 0;
const TEKO_MARKET_ICON_PATH = path.join(__dirname, 'public', 'teko-market-icon.png');

function shareError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

function normalizeShareDomain(value) {
  const domain = String(value || '').trim().toLowerCase().replace(/\.$/, '');
  if (
    domain.length > 253
    || !domain.includes('.')
    || !domain.split('.').every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))
  ) {
    throw shareError(400, 'INVALID_SHARE_DOMAIN', 'Enter a valid share subdomain without a scheme or path.');
  }
  if (domain === 'share.myteko.me') return DEFAULT_SHARE_CONFIG.shareDomain;
  return domain;
}

function normalizeHttpsUrl(value, allowedHosts, code, label) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw shareError(400, code, `Enter a valid HTTPS ${label} URL.`);
  }
  if (
    url.protocol !== 'https:'
    || url.username
    || url.password
    || url.hash
    || (allowedHosts && !allowedHosts.has(url.hostname.toLowerCase()))
  ) {
    throw shareError(400, code, `Enter a valid HTTPS ${label} URL.`);
  }
  return url.toString();
}

function normalizeFingerprint(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const compact = raw.replaceAll(':', '').toUpperCase();
  if (!/^[A-F0-9]{64}$/.test(compact)) {
    throw shareError(400, 'INVALID_ANDROID_FINGERPRINT', 'Enter the Android signing certificate SHA-256 fingerprint.');
  }
  return compact.match(/.{2}/g).join(':');
}

function validateShareConfig(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw shareError(400, 'INVALID_SHARE_CONFIG', 'A sharing configuration object is required.');
  }
  const enabled = input.enabled === true;
  const config = {
    enabled,
    shareDomain: normalizeShareDomain(input.shareDomain ?? DEFAULT_SHARE_CONFIG.shareDomain),
    googlePlayUrl: normalizeHttpsUrl(
      input.googlePlayUrl,
      new Set(['play.google.com']),
      'INVALID_GOOGLE_PLAY_URL',
      'Google Play Store',
    ),
    appleAppStoreUrl: normalizeHttpsUrl(
      input.appleAppStoreUrl,
      new Set(['apps.apple.com']),
      'INVALID_APP_STORE_URL',
      'Apple App Store',
    ),
    iosAppStoreDeployed: input.iosAppStoreDeployed === true,
    androidPackageName: String(input.androidPackageName ?? DEFAULT_SHARE_CONFIG.androidPackageName).trim(),
    androidSha256CertFingerprint: normalizeFingerprint(input.androidSha256CertFingerprint),
    iosTeamId: String(input.iosTeamId || '').trim().toUpperCase(),
    iosBundleId: String(input.iosBundleId ?? DEFAULT_SHARE_CONFIG.iosBundleId).trim(),
    defaultDestination: normalizeHttpsUrl(
      input.defaultDestination ?? DEFAULT_SHARE_CONFIG.defaultDestination,
      null,
      'INVALID_SHARE_DESTINATION',
      'default destination',
    ),
  };
  if (config.iosAppStoreDeployed && !config.appleAppStoreUrl) {
    throw shareError(400, 'IOS_APP_STORE_DEPLOYMENT_REQUIRES_URL', 'Configure the Apple App Store URL before marking the iOS app as deployed.');
  }
  if (!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(config.androidPackageName)) {
    throw shareError(400, 'INVALID_ANDROID_PACKAGE', 'Enter a valid Android package identifier.');
  }
  if (!/^[A-Z0-9]{10}$/.test(config.iosTeamId) && config.iosTeamId !== '') {
    throw shareError(400, 'INVALID_IOS_TEAM_ID', 'Enter the 10-character Apple Developer Team ID.');
  }
  if (!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(config.iosBundleId)) {
    throw shareError(400, 'INVALID_IOS_BUNDLE_ID', 'Enter a valid iOS bundle identifier.');
  }
  if (enabled && (
    config.shareDomain !== 'share.myteko.africa'
    || config.androidPackageName !== 'tg.teko.app'
    || config.iosBundleId !== 'tg.teko.app'
  )) {
    throw shareError(
      409,
      'SHARE_NATIVE_CONFIG_MISMATCH',
      'The domain and app identifiers must match the current TEKO mobile build before sharing can be enabled.',
    );
  }
  return config;
}

async function loadShareConfig(pool) {
  if (shareConfigCache && shareConfigCacheExpiresAt > Date.now()) {
    return { ...shareConfigCache };
  }
  const result = await pool.query(
    `SELECT setting_value
       FROM teko_runtime_settings
      WHERE setting_key = 'share_config'
      LIMIT 1`,
  );
  const config = result.rowCount
    ? validateShareConfig(result.rows[0].setting_value)
    : { ...DEFAULT_SHARE_CONFIG };
  shareConfigCache = config;
  shareConfigCacheExpiresAt = Date.now() + 5_000;
  return { ...config };
}

function invalidateShareConfigCache() {
  shareConfigCache = null;
  shareConfigCacheExpiresAt = 0;
}

function buildAndroidAssetLinks(config) {
  if (!config.androidPackageName || !config.androidSha256CertFingerprint) return [];
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: config.androidPackageName,
      sha256_cert_fingerprints: [config.androidSha256CertFingerprint],
    },
  }];
}

function buildAppleAppSiteAssociation(config) {
  if (!config.iosTeamId || !config.iosBundleId) {
    return { applinks: { apps: [], details: [] } };
  }
  return {
    applinks: {
      apps: [],
      details: [{
        appID: `${config.iosTeamId}.${config.iosBundleId}`,
        components: [{ '/': '/boutique/*', comment: 'Ouvrir une boutique TEKO partagée' }],
      }],
    },
  };
}

function publicImageUrl(value) {
  const raw = typeof value === 'string' ? value : value?.uri || value?.image || '';
  try {
    const url = new URL(String(raw));
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : '';
  } catch {
    return '';
  }
}

function publicThemeColor(value) {
  const raw = String(value || '').trim();
  return /^#[0-9A-Fa-f]{6}$/.test(raw) ? raw : '#153E90';
}

function publicShopFromRow(row) {
  if (!row) return null;
  const data = row.data && typeof row.data === 'object' ? row.data : {};
  const logoUrl = publicImageUrl(data.logo || data.avatar || data.photo);
  const bannerUrl = publicImageUrl(data.banner || data.cover || data.image);
  const imageUrl = bannerUrl || logoUrl;
  const categories = Array.isArray(data.categories)
    ? data.categories.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()).slice(0, 3)
    : [];
  return {
    id: row.id,
    name: String(row.name || '').slice(0, 120),
    status: 'published',
    visibility: 'public',
    description: String(data.description || data.desc || '').trim().slice(0, 500),
    category: categories.join(' · ') || String(data.category || '').trim().slice(0, 160),
    city: String(row.city || '').trim().slice(0, 120),
    logo: logoUrl,
    cover: bannerUrl,
    logoUrl,
    bannerUrl,
    imageUrl,
    themeColor: publicThemeColor(data.theme?.primaryColor),
    certified: row.active_certification === true || row.admin_certified_at != null,
  };
}

async function getPublicShareShop(pool, shopId) {
  const result = await pool.query(
    `SELECT s.id, s.name, s.city, s.data, s.admin_certified_at,
            (s.admin_certified_at IS NOT NULL OR EXISTS (
              SELECT 1 FROM teko_seller_certification_subscriptions c
               WHERE c.shop_id = s.id AND c.status = 'active' AND c.expires_at > now()
            )) AS active_certification
       FROM teko_shops s
      WHERE s.id = $1 AND s.status = 'published' AND s.visibility = 'public'
      LIMIT 1`,
    [String(shopId || '').slice(0, 100)],
  );
  return publicShopFromRow(result.rows[0]);
}

async function recordShareMetric(pool, shopId, eventType) {
  const column = SHARE_METRIC_COLUMNS[eventType];
  if (!column) throw shareError(400, 'INVALID_SHARE_EVENT', 'The share event is not supported.');
  await pool.query(
    `INSERT INTO teko_share_stats_daily (shop_id, day, ${column})
     VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (shop_id, day)
     DO UPDATE SET ${column} = teko_share_stats_daily.${column} + 1`,
    [String(shopId || '').slice(0, 100)],
  );
}

function sendShareHtml(res, status, html, headOnly = false) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
  });
  res.end(headOnly ? undefined : html);
}

function sendTekoMarketIcon(res, headOnly = false) {
  const icon = fs.readFileSync(TEKO_MARKET_ICON_PATH);
  res.writeHead(200, {
    'Content-Type': 'image/png',
    'Content-Length': icon.length,
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(headOnly ? undefined : icon);
}

async function handleShareHttpRequest(pool, req, res, url, requestHost) {
  const config = await loadShareConfig(pool);
  if (String(requestHost || '').toLowerCase() !== config.shareDomain) return false;
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'GET' || req.method === 'HEAD') {
    if (pathname === '/teko-market-icon.png') {
      sendTekoMarketIcon(res, req.method === 'HEAD');
      return true;
    }
    if (pathname === '/.well-known/assetlinks.json') {
      const body = JSON.stringify(buildAndroidAssetLinks(config));
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    }
    if (pathname === '/.well-known/apple-app-site-association' || pathname === '/apple-app-site-association') {
      const body = JSON.stringify(buildAppleAppSiteAssociation(config));
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    }
  }

  if (pathname === '/' && (req.method === 'GET' || req.method === 'HEAD')) {
    sendShareHtml(res, 200, renderShareHome(config), req.method === 'HEAD');
    return true;
  }

  const shopMatch = pathname.match(/^\/boutique\/([A-Za-z0-9_-]{1,100})$/);
  const installerMatch = pathname.match(/^\/installer\/(android|ios)\/([A-Za-z0-9_-]{1,100})$/);
  if (!shopMatch && !installerMatch) return false;
  if (!config.enabled) {
    sendShareHtml(res, 404, renderShareHome(config), req.method === 'HEAD');
    return true;
  }

  const shopId = shopMatch ? shopMatch[1] : installerMatch[2];
  const shop = await getPublicShareShop(pool, shopId);
  if (!shop) {
    sendShareHtml(
      res,
      404,
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>TEKO · Boutique indisponible</title></head><body style="font:16px system-ui,sans-serif;background:#f4f7f4;color:#17231d;min-height:100vh;display:grid;place-items:center;margin:0"><main><h1>Cette boutique n’est pas disponible.</h1><a href="/">Retour à TEKO</a></main></body></html>',
      req.method === 'HEAD',
    );
    return true;
  }

  if (installerMatch) {
    if (req.method !== 'GET') {
      sendShareHtml(res, 405, renderSharePage(shop, config), true);
      return true;
    }
    const storeUrl = installerMatch[1] === 'android' ? config.googlePlayUrl : config.appleAppStoreUrl;
    if (!storeUrl) {
      sendShareHtml(res, 503, renderSharePage(shop, config));
      return true;
    }
    await recordShareMetric(
      pool,
      shop.id,
      installerMatch[1] === 'android' ? 'google_play_redirect' : 'app_store_redirect',
    );
    res.writeHead(302, {
      Location: storeUrl,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    });
    res.end();
    return true;
  }

  if (req.method === 'GET') {
    const userAgent = String(req.headers['user-agent'] || '');
    if (!/bot|crawler|spider|facebookexternalhit|whatsapp|telegrambot|twitterbot|slackbot|discordbot|pinterest|googlebot/i.test(userAgent)) {
      await recordShareMetric(pool, shop.id, 'landing_click');
    }
  }
  sendShareHtml(res, 200, renderSharePage(shop, config), req.method === 'HEAD');
  return true;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function renderSharePage(shop, config) {
  const id = encodeURIComponent(shop.id);
  const title = `${shop.name} · TEKO`;
  const description = shop.description || `Découvrez la boutique ${shop.name} sur TEKO.`;
  const openAppUrl = `teko://boutique/${id}?source=share`;
  const logo = shop.logoUrl
    ? `<img class="shop-logo" src="${escapeHtml(shop.logoUrl)}" alt="Logo de ${escapeHtml(shop.name)}">`
    : `<div class="shop-logo shop-logo-fallback" aria-hidden="true">${escapeHtml(shop.name.slice(0, 1).toUpperCase() || 'B')}</div>`;
  const cover = shop.bannerUrl
    ? `<img class="cover-image" src="${escapeHtml(shop.bannerUrl)}" alt="" fetchpriority="high">`
    : '';
  const imageMeta = shop.imageUrl
    ? `<meta property="og:image" content="${escapeHtml(shop.imageUrl)}">`
    : '';
  const shareUrl = `https://${config.shareDomain}/boutique/${id}?source=share`;
  const androidHref = config.googlePlayUrl ? `/installer/android/${id}` : '';
  const iosHref = config.appleAppStoreUrl ? `/installer/ios/${id}` : '';
  const category = shop.category || shop.city || '';
  const themeColor = publicThemeColor(shop.themeColor);
  const installHidden = !androidHref && !iosHref ? ' hidden' : '';

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="index,follow"><title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(shareUrl)}">
 ${imageMeta}<meta name="theme-color" content="#FAF8F5">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#FAF8F5;color:#171923;font:16px system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.page{width:min(100% - 36px,430px);min-height:100vh;margin:0 auto;display:flex;flex-direction:column;justify-content:center;padding:25px 0 22px}.shop{width:100%;margin-block:auto;text-align:center}
.cover{position:relative;width:100%;height:clamp(120px,34vw,160px);overflow:hidden;border-radius:15px;background:linear-gradient(135deg,#EAD1B5,#D5B28C)}.cover-image{display:block;width:100%;height:100%;object-fit:cover}
.identity{display:flex;flex-direction:column;align-items:center;margin-top:-45px;position:relative}.shop-logo{width:90px;height:90px;flex:none;border:5px solid #fff;border-radius:50%;object-fit:cover;background:#fff;box-shadow:0 5px 16px #20212420}.shop-logo-fallback{display:grid;place-items:center;color:var(--shop-brand-color,#153E90);background:#fff;font:800 32px system-ui,sans-serif}
.badge{display:inline-flex;align-items:center;gap:6px;margin:14px 0 0;padding:6px 12px;border-radius:999px;background:#EEF2FB;color:#153E90;font-size:12px;font-weight:700}.badge svg{width:14px;height:14px;fill:currentColor}
.name{margin:14px 0 0;color:#171923;font-size:clamp(24px,6.3vw,30px);line-height:1.16;font-weight:800;letter-spacing:-.7px;overflow-wrap:anywhere}.category{margin:7px 0 0;color:#687080;font-size:14px;line-height:20px}
.copy{margin:18px auto 23px;max-width:370px;color:#242833;font-size:15px;line-height:1.55;white-space:pre-line;overflow-wrap:anywhere}.actions{display:grid;gap:10px}.button{display:flex;justify-content:center;align-items:center;gap:9px;min-height:52px;padding:12px 16px;border-radius:10px;text-align:center;text-decoration:none;font-size:15px;font-weight:700;transition:transform .16s ease,filter .16s ease}.button:active{transform:scale(.985)}.primary{background:var(--shop-brand-color,#153E90);color:#fff;box-shadow:0 4px 12px #153e9024}.primary:hover{filter:brightness(.92)}.button-icon{width:17px;height:17px;flex:none}.secondary{border:1px solid #D4D6DA;color:#171923;background:#fff}.secondary:hover{background:#F6F6F4}
.foot{display:flex;align-items:center;justify-content:center;margin-top:20px;padding-top:20px;border-top:1px solid #E5E2DE;color:#707681;font-size:13px;text-align:center}.foot strong{margin-left:4px;color:#153E90;font-weight:700}
@media(min-width:600px){.page{padding-top:36px;padding-bottom:32px}.cover{height:180px}.identity{margin-top:-48px}.shop-logo{width:96px;height:96px}.copy{font-size:16px}}
@media(prefers-reduced-motion:reduce){.button{transition:none}}
</style></head>
<body><main class="page"><article class="shop" style="--shop-brand-color:${escapeHtml(themeColor)}">
<div class="cover">${cover}</div><div class="identity">${logo}
${shop.certified ? '<span class="badge"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0 9.8 1.2l2.2-.1.9 2 2 1-.2 2.2L16 8l-1.3 1.8.2 2.2-2 1-.9 2-2.2-.1L8 16l-1.8-1.1-2.2.1-.9-2-2-1 .2-2.2L0 8l1.3-1.8-.2-2.2 2-1 .9-2 2.2.1L8 0Zm-1 10.8 5-5-1.1-1.1L7 8.6 5.2 6.8 4 8l3 2.8Z"/></svg>Boutique officielle</span>' : ''}
<h1 class="name">${escapeHtml(shop.name)}</h1>${category ? `<p class="category">${escapeHtml(category)}</p>` : ''}</div>
<p class="copy">${escapeHtml(description)}</p><div class="actions">
<a class="button primary" id="open-app" href="${escapeHtml(openAppUrl)}">Ouvrir la boutique dans Teko<svg class="button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 3h7v7M21 3l-9 9"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/></svg></a>
<a class="button secondary" id="install-app" href="#"${installHidden}>Télécharger l’application Teko Market</a>
</div></article>
<footer class="foot">Propulsé et popularisé par <strong>Teko Market</strong></footer></main>
<script>
(function(){var ua=navigator.userAgent||"";var ios=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);var android=/Android/i.test(ua);var install=document.getElementById("install-app");var target=android?${JSON.stringify(androidHref)}:(ios?${JSON.stringify(iosHref)}:"");if(target){install.href=target;install.hidden=false;if(android||ios){window.setTimeout(function(){if(!document.hidden)window.location.assign(target)},2400)}}else if(android||ios){install.hidden=true}else{install.hidden=${!androidHref && !iosHref};if(!install.hidden)install.href=${JSON.stringify(androidHref || iosHref)}}})();
</script></body></html>`;
}

function renderShareHome(config) {
  const destination = config.defaultDestination
    ? `<a class="button" href="${escapeHtml(config.defaultDestination)}">Découvrir TEKO</a>`
    : '<p>Partagez un lien de boutique TEKO pour la découvrir.</p>';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow"><meta name="theme-color" content="#078b45"><title>TEKO · Boutiques</title><meta name="description" content="Découvrez les boutiques TEKO."><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f4;color:#17231d;font:16px system-ui,sans-serif}.box{width:min(90%,440px);padding:32px;border:1px solid #e2e9e3;border-radius:22px;background:white;text-align:center}.brand{color:#078b45;font-size:30px;font-weight:900}.button{display:inline-block;margin-top:20px;padding:13px 18px;border-radius:12px;background:#078b45;color:white;text-decoration:none;font-weight:750}</style></head><body><main class="box"><div class="brand">TEKO</div>${destination}</main></body></html>`;
}

module.exports = {
  DEFAULT_SHARE_CONFIG,
  SHARE_METRIC_COLUMNS,
  buildAndroidAssetLinks,
  buildAppleAppSiteAssociation,
  handleShareHttpRequest,
  getPublicShareShop,
  invalidateShareConfigCache,
  loadShareConfig,
  normalizeShareDomain,
  publicShopFromRow,
  recordShareMetric,
  renderShareHome,
  renderSharePage,
  validateShareConfig,
};
