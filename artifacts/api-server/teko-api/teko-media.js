const fs = require('node:fs/promises');
const { createReadStream, createWriteStream } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { createHash, randomUUID } = require('node:crypto');
const { removeKycFiles, resolveKycFilePath } = require('./teko-kyc');
const {
  deleteR2Object,
  getStorageProvider,
  headR2Object,
  putR2Object,
  publicR2Url,
  readR2ObjectBuffer,
} = require('./teko-r2-storage');

const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_SHOP_LOGO_BYTES = 1 * 1024 * 1024;
const MAX_SHOP_BANNER_BYTES = 5 * 1024 * 1024;
const MAX_KYC_UPLOAD_BYTES = 3 * 1024 * 1024;
const MAX_APP_UPDATE_BANNER_BYTES = 2 * 1024 * 1024;
const MAX_HOME_BANNER_BYTES = 5 * 1024 * 1024;
const MAX_APP_ICON_BYTES = 5 * 1024 * 1024;
const MAX_TEKO_AI_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PRODUCT_UPLOADS = 8;
const MAX_KYC_UPLOADS = 4;
const MAX_APP_UPDATE_BANNER_UPLOADS = 2;
const PUBLIC_ROOT = path.resolve(__dirname, 'public');
const MIME_EXTENSIONS = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
});
let activeProductUploads = 0;
let activeKycUploads = 0;
let activeAppUpdateBannerUploads = 0;
let activeHomeBannerUploads = 0;
let activeAppIconUploads = 0;

function mediaError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function normalizeImageMimeType(value) {
  return String(value || '').split(';')[0].trim().toLowerCase();
}

function imageSignatureMatches(buffer, mimeType) {
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer.length >= 8
      && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === 'image/webp') {
    return buffer.length >= 12
      && buffer.toString('ascii', 0, 4) === 'RIFF'
      && buffer.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

function configuredPublicBaseUrl() {
  const raw = String(process.env.MEDIA_PUBLIC_BASE_URL || 'https://api.pagetstudio-back.top').trim();
  try {
    const url = new URL(raw);
    if (
      url.protocol !== 'https:'
      || url.username
      || url.password
      || (url.pathname !== '/' && url.pathname !== '')
      || url.search
      || url.hash
    ) {
      throw new Error();
    }
    return url.origin;
  } catch {
    throw mediaError(503, 'MEDIA_PUBLIC_URL_NOT_CONFIGURED', 'Public image delivery is not configured.');
  }
}

function publicStorageRoot() {
  const configured = String(process.env.MEDIA_STORAGE_DIR || '').trim();
  const resolved = configured ? path.resolve(configured) : path.join(PUBLIC_ROOT, 'media');
  if (configured && !path.isAbsolute(configured)) {
    throw mediaError(503, 'MEDIA_STORAGE_NOT_CONFIGURED', 'Public image storage must use an absolute path.');
  }
  if (!resolved.startsWith(`${PUBLIC_ROOT}${path.sep}`)) {
    throw mediaError(503, 'MEDIA_STORAGE_NOT_PUBLIC', 'Public images must be stored in the API website media directory.');
  }
  return resolved;
}

function acquireUploadSlot(kind) {
  if (kind === 'kyc') {
    if (activeKycUploads >= MAX_KYC_UPLOADS) {
      throw mediaError(429, 'UPLOAD_BUSY', 'Too many verification photos are uploading. Try again shortly.');
    }
    activeKycUploads += 1;
    return () => { activeKycUploads -= 1; };
  }
  if (activeProductUploads >= MAX_PRODUCT_UPLOADS) {
    throw mediaError(429, 'UPLOAD_BUSY', 'Too many product photos are uploading. Try again shortly.');
  }
  activeProductUploads += 1;
  return () => { activeProductUploads -= 1; };
}

async function streamImageToFile(req, targetPath, mimeType, maxBytes, fileMode, directoryMode) {
  const declaredLength = Number(req.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    req.resume();
    throw mediaError(413, 'MEDIA_FILE_TOO_LARGE', 'The image is larger than the allowed size.');
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: directoryMode });
  await fs.chmod(path.dirname(targetPath), directoryMode).catch(() => {});
  let byteSize = 0;
  let header = Buffer.alloc(0);
  const digest = createHash('sha256');
  const guard = new Transform({
    transform(chunk, _encoding, callback) {
      byteSize += chunk.length;
      if (byteSize > maxBytes) {
        callback(mediaError(413, 'MEDIA_FILE_TOO_LARGE', 'The image is larger than the allowed size.'));
        return;
      }
      digest.update(chunk);
      if (header.length < 12) {
        header = Buffer.concat([header, chunk.subarray(0, 12 - header.length)]);
      }
      callback(null, chunk);
    },
  });

  try {
    await pipeline(
      req,
      guard,
      createWriteStream(targetPath, { flags: 'wx', mode: fileMode }),
    );
    if (!byteSize) throw mediaError(400, 'EMPTY_MEDIA_FILE', 'Choose a non-empty image.');
    if (!imageSignatureMatches(header, mimeType)) {
      throw mediaError(400, 'INVALID_MEDIA_FILE', 'The image content does not match its file type.');
    }
    return { byteSize, checksumSha256: digest.digest('hex') };
  } catch (error) {
    await fs.unlink(targetPath).catch(() => {});
    if (error.status) throw error;
    if (req.aborted || error.code === 'ERR_STREAM_PREMATURE_CLOSE') {
      throw mediaError(400, 'UPLOAD_INTERRUPTED', 'The image upload was interrupted. Try again.');
    }
    throw error;
  }
}

function localImagePath(kind, storageKey) {
  if (kind === 'kyc') return resolveKycFilePath(storageKey);
  if (!isSafeProductStorageKey(storageKey)) {
    throw mediaError(400, 'INVALID_STORAGE_KEY', 'The image storage key is invalid.');
  }
  const root = publicStorageRoot();
  const targetPath = path.resolve(root, ...storageKey.split('/'));
  if (!targetPath.startsWith(`${root}${path.sep}`)) {
    throw mediaError(400, 'INVALID_STORAGE_KEY', 'The image storage key is invalid.');
  }
  return targetPath;
}

async function receiveValidatedImage(req, {
  kind,
  storageKey,
  mimeType,
  maxBytes,
  fileMode,
  directoryMode,
}) {
  const storageProvider = getStorageProvider(kind);
  const targetPath = storageProvider === 'local'
    ? localImagePath(kind, storageKey)
    : path.join(os.tmpdir(), 'teko-r2-staging', randomUUID(), `${randomUUID()}.upload`);
  if (kind === 'kyc' && storageProvider === 'local') {
    const root = resolveKycStorageRoot();
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    await fs.chmod(root, 0o700);
  }

  let objectUploaded = false;
  try {
    const stored = await streamImageToFile(
      req,
      targetPath,
      mimeType,
      maxBytes,
      storageProvider === 'r2' ? 0o600 : fileMode,
      storageProvider === 'r2' ? 0o700 : directoryMode,
    );
    if (storageProvider === 'r2') {
      await putR2Object(kind, storageKey, {
        body: createReadStream(targetPath),
        contentType: mimeType,
        contentLength: stored.byteSize,
        checksumSha256: stored.checksumSha256,
      });
      objectUploaded = true;
      await fs.rm(path.dirname(targetPath), { recursive: true, force: true });
      return { storageProvider, stored, targetPath: null, objectUploaded };
    }
    return { storageProvider, stored, targetPath, objectUploaded: false };
  } catch (error) {
    if (objectUploaded) {
      await deleteR2Object(kind, storageKey).catch(() => {});
    }
    if (storageProvider === 'r2') {
      await fs.rm(path.dirname(targetPath), { recursive: true, force: true }).catch(() => {});
    } else {
      await fs.unlink(targetPath).catch(() => {});
    }
    throw error;
  }
}

async function cleanupImageStorage(kind, storageKey, upload) {
  if (!upload) return;
  if (upload.objectUploaded) {
    await deleteR2Object(kind, storageKey);
  } else if (upload.targetPath) {
    await fs.unlink(upload.targetPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

function assertImageMimeType(req) {
  const mimeType = normalizeImageMimeType(req.headers['content-type']);
  if (!MIME_EXTENSIONS[mimeType]) {
    req.resume();
    throw mediaError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Upload a JPEG, PNG, or WebP image.');
  }
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') {
    req.resume();
    throw mediaError(415, 'UNSUPPORTED_MEDIA_ENCODING', 'Compressed request bodies are not supported.');
  }
  return mimeType;
}

function isSafeProductStorageKey(storageKey) {
  return /^\d{4}\/(?:0[1-9]|1[0-2])\/[a-f0-9-]+\.(?:jpg|png|webp)$/i.test(String(storageKey || ''));
}

function publicMediaUrl(storageKey, storageProvider = getStorageProvider('public')) {
  if (!isSafeProductStorageKey(storageKey)) {
    throw mediaError(400, 'INVALID_STORAGE_KEY', 'The image storage key is invalid.');
  }
  if (storageProvider === 'r2') return publicR2Url(storageKey);
  if (storageProvider !== 'local') {
    throw mediaError(503, 'MEDIA_STORAGE_PROVIDER_INVALID', 'Public image storage is not configured.');
  }
  const encodedKey = String(storageKey).split('/').map(encodeURIComponent).join('/');
  return `${configuredPublicBaseUrl()}/media/${encodedKey}`;
}

function validateProductMediaIds(value, { required = true, min = required ? 1 : 0, max = 3 } = {}) {
  if (value === undefined && !required) return [];
  if (!Array.isArray(value) || value.length < min) {
    throw mediaError(400, 'PRODUCT_MEDIA_REQUIRED', `Add at least ${min} product photos.`);
  }
  if (value.length > max) {
    throw mediaError(400, 'PRODUCT_MEDIA_LIMIT', `Use at most ${max} product photos.`);
  }
  const ids = value.map((item) => String(item || '').trim());
  if (ids.some((id) => !/^media-[A-Za-z0-9-]{16,100}$/.test(id)) || new Set(ids).size !== ids.length) {
    throw mediaError(400, 'INVALID_PRODUCT_MEDIA', 'The selected product photos are invalid.');
  }
  return ids;
}

async function readSellerProductImagesForAi(pool, { ownerId, shopId, assetIds }) {
  const ids = validateProductMediaIds(assetIds);
  const assets = await pool.query(
    `SELECT id, storage_key, mime_type, byte_size, storage_provider
       FROM teko_media_assets
      WHERE id = ANY($1::text[])
        AND owner_id = $2
        AND shop_id = $3
        AND is_private = false
        AND data->>'purpose' = 'product_image'`,
    [ids, ownerId, shopId],
  );
  if (assets.rowCount !== ids.length) {
    throw mediaError(400, 'TEKO_AI_IMAGE_INVALID', 'Une photo est absente ou ne correspond pas à cette boutique.');
  }

  const byId = new Map(assets.rows.map((asset) => [asset.id, asset]));
  let totalBytes = 0;
  const images = [];
  for (const id of ids) {
    const asset = byId.get(id);
    const mimeType = normalizeImageMimeType(asset?.mime_type);
    if (!asset || !MIME_EXTENSIONS[mimeType] || !isSafeProductStorageKey(asset.storage_key)) {
      throw mediaError(400, 'TEKO_AI_IMAGE_INVALID', 'Une photo n’est pas valide pour cette génération.');
    }

    const storageProvider = asset.storage_provider || 'local';
    let file;
    try {
      let byteSize;
      if (storageProvider === 'r2') {
        const stored = await headR2Object('public', asset.storage_key);
        byteSize = Number(stored.ContentLength);
      } else if (storageProvider === 'local' || storageProvider === 'local_r2') {
        const targetPath = localImagePath('public', asset.storage_key);
        const stat = await fs.stat(targetPath);
        if (!stat.isFile()) {
          throw mediaError(503, 'TEKO_AI_IMAGE_UNAVAILABLE', 'Une photo n’est plus disponible dans le stockage TEKO.');
        }
        byteSize = stat.size;
        if (byteSize < 1 || byteSize > MAX_PRODUCT_IMAGE_BYTES) {
          throw mediaError(413, 'TEKO_AI_IMAGE_TOO_LARGE', 'Une photo dépasse la taille maximale autorisée.');
        }
        file = await fs.readFile(targetPath);
      } else {
        throw mediaError(503, 'TEKO_AI_IMAGE_UNAVAILABLE', 'Une photo n’est plus disponible dans le stockage TEKO.');
      }
      if (!byteSize || byteSize < 1 || byteSize > MAX_PRODUCT_IMAGE_BYTES) {
        throw mediaError(413, 'TEKO_AI_IMAGE_TOO_LARGE', 'Une photo dépasse la taille maximale autorisée.');
      }
      totalBytes += byteSize;
      if (totalBytes > MAX_TEKO_AI_IMAGE_BYTES) {
        throw mediaError(413, 'TEKO_AI_IMAGES_TOO_LARGE', 'La taille totale des photos est trop importante pour TEKO AI.');
      }
      if (storageProvider === 'r2') {
        file = await readR2ObjectBuffer('public', asset.storage_key, { maxBytes: MAX_PRODUCT_IMAGE_BYTES });
      }
    } catch (error) {
      if (error.status) throw error;
      throw mediaError(503, 'TEKO_AI_IMAGE_UNAVAILABLE', 'Une photo n’est plus disponible dans le stockage TEKO.');
    }

    if (!imageSignatureMatches(file, mimeType)) {
      throw mediaError(400, 'TEKO_AI_IMAGE_INVALID', 'Le contenu d’une photo ne correspond pas à son format.');
    }
    images.push({ id, mimeType, data: file.toString('base64') });
  }
  return images;
}

async function uploadSellerPublicImage(req, pool, { ownerId, shopId, purpose = 'product_image' }) {
  if (!['product_image', 'shop_logo', 'shop_banner'].includes(purpose)) {
    throw mediaError(400, 'INVALID_MEDIA_PURPOSE', 'Choose a supported image purpose.');
  }
  const releaseSlot = acquireUploadSlot('product');
  let upload;
  let storageKey;
  try {
    const mimeType = assertImageMimeType(req);
    const extension = MIME_EXTENSIONS[mimeType];
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    storageKey = `${year}/${month}/${randomUUID()}.${extension}`;
    const maxBytes = purpose === 'shop_logo'
      ? MAX_SHOP_LOGO_BYTES
      : purpose === 'shop_banner' ? MAX_SHOP_BANNER_BYTES : MAX_PRODUCT_IMAGE_BYTES;
    upload = await receiveValidatedImage(req, {
      kind: 'public',
      storageKey,
      mimeType,
      maxBytes,
      fileMode: 0o644,
      directoryMode: 0o755,
    });
    const id = `media-${randomUUID()}`;
    const url = publicMediaUrl(storageKey, upload.storageProvider);
    await pool.query(
      `INSERT INTO teko_media_assets
        (id, owner_id, shop_id, storage_key, public_url, mime_type, byte_size, is_private, storage_provider, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8, $9::jsonb)`,
      [id, ownerId, shopId, storageKey, url, mimeType, upload.stored.byteSize, upload.storageProvider,
        JSON.stringify({ purpose, checksumSha256: upload.stored.checksumSha256 })],
    );
    return { id, url, mimeType, byteSize: upload.stored.byteSize };
  } catch (error) {
    if (storageKey) await cleanupImageStorage('public', storageKey, upload).catch(() => {});
    throw error;
  } finally {
    releaseSlot();
  }
}

async function validateShopLogoAsset(pool, { ownerId, shopId, logo }) {
  if (!logo || typeof logo !== 'object' || Array.isArray(logo)) return logo;
  const assetId = String(logo.mediaAssetId || '').trim();
  const imageUrl = String(logo.uri || logo.image || '').trim();
  if (!assetId) {
    if (/^(file|content):\/\//i.test(imageUrl)) {
      throw mediaError(400, 'SHOP_LOGO_UPLOAD_REQUIRED', 'Upload the shop logo to TEKO before saving the shop.');
    }
    return logo;
  }

  const asset = await pool.query(
    `SELECT public_url, mime_type
       FROM teko_media_assets
      WHERE id = $1
        AND owner_id = $2
        AND shop_id = $3
        AND is_private = false
        AND data->>'purpose' = 'shop_logo'
      LIMIT 1`,
    [assetId, ownerId, shopId],
  );
  const row = asset.rows[0];
  if (!row?.public_url || imageUrl !== row.public_url) {
    throw mediaError(400, 'INVALID_SHOP_LOGO_ASSET', 'The uploaded shop logo is invalid or belongs to another shop.');
  }
  return { ...logo, uri: row.public_url, mimeType: row.mime_type };
}

async function validateShopBannerAsset(pool, { ownerId, shopId, banner }) {
  if (banner == null || banner === '') return banner;
  const assetId = String(banner?.mediaAssetId || '').trim();
  const imageUrl = String(typeof banner === 'string' ? banner : banner?.uri || banner?.image || '').trim();
  if (!assetId) {
    if (/^(file|content):\/\//i.test(imageUrl)) {
      throw mediaError(400, 'SHOP_BANNER_UPLOAD_REQUIRED', 'Upload the shop banner to TEKO before saving the shop.');
    }
    return banner;
  }

  const asset = await pool.query(
    `SELECT public_url, mime_type
       FROM teko_media_assets
      WHERE id = $1
        AND owner_id = $2
        AND shop_id = $3
        AND is_private = false
        AND data->>'purpose' = 'shop_banner'
      LIMIT 1`,
    [assetId, ownerId, shopId],
  );
  const row = asset.rows[0];
  if (!row?.public_url || imageUrl !== row.public_url) {
    throw mediaError(400, 'INVALID_SHOP_BANNER_ASSET', 'The uploaded shop banner is invalid or belongs to another shop.');
  }
  return { ...banner, uri: row.public_url, mimeType: row.mime_type };
}

async function uploadAppUpdateBanner(req, pool, { ownerId }) {
  if (activeAppUpdateBannerUploads >= MAX_APP_UPDATE_BANNER_UPLOADS) {
    throw mediaError(429, 'UPLOAD_BUSY', 'Too many update banners are uploading. Try again shortly.');
  }
  activeAppUpdateBannerUploads += 1;
  let upload;
  let storageKey;
  try {
    const mimeType = assertImageMimeType(req);
    const extension = MIME_EXTENSIONS[mimeType];
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    storageKey = `${year}/${month}/${randomUUID()}.${extension}`;
    upload = await receiveValidatedImage(req, {
      kind: 'public',
      storageKey,
      mimeType,
      maxBytes: MAX_APP_UPDATE_BANNER_BYTES,
      fileMode: 0o644,
      directoryMode: 0o755,
    });
    const id = `media-${randomUUID()}`;
    const url = publicMediaUrl(storageKey, upload.storageProvider);
    await pool.query(
      `INSERT INTO teko_media_assets
         (id, owner_id, storage_key, public_url, mime_type, byte_size, is_private, storage_provider, data)
       VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8::jsonb)`,
      [id, ownerId, storageKey, url, mimeType, upload.stored.byteSize, upload.storageProvider,
        JSON.stringify({ purpose: 'app_update_banner', checksumSha256: upload.stored.checksumSha256 })],
    );
    return { id, url, mimeType, byteSize: upload.stored.byteSize };
  } catch (error) {
    if (storageKey) await cleanupImageStorage('public', storageKey, upload).catch(() => {});
    throw error;
  } finally {
    activeAppUpdateBannerUploads -= 1;
  }
}

async function uploadHomeBannerImage(req, pool, { ownerId }) {
  if (activeHomeBannerUploads >= 3) {
    throw mediaError(429, 'UPLOAD_BUSY', 'Too many promotion images are uploading. Try again shortly.');
  }
  activeHomeBannerUploads += 1;
  let upload;
  let storageKey;
  try {
    const mimeType = assertImageMimeType(req);
    const extension = MIME_EXTENSIONS[mimeType];
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    storageKey = `${year}/${month}/${randomUUID()}.${extension}`;
    upload = await receiveValidatedImage(req, {
      kind: 'public',
      storageKey,
      mimeType,
      maxBytes: MAX_HOME_BANNER_BYTES,
      fileMode: 0o644,
      directoryMode: 0o755,
    });
    const id = `media-${randomUUID()}`;
    const url = publicMediaUrl(storageKey, upload.storageProvider);
    await pool.query(
      `INSERT INTO teko_media_assets
         (id, owner_id, storage_key, public_url, mime_type, byte_size, is_private, storage_provider, data)
       VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8::jsonb)`,
      [id, ownerId, storageKey, url, mimeType, upload.stored.byteSize, upload.storageProvider,
        JSON.stringify({ purpose: 'home_promotion_banner', checksumSha256: upload.stored.checksumSha256 })],
    );
    return { id, url, mimeType, byteSize: upload.stored.byteSize };
  } catch (error) {
    if (storageKey) await cleanupImageStorage('public', storageKey, upload).catch(() => {});
    throw error;
  } finally {
    activeHomeBannerUploads -= 1;
  }
}

async function uploadAppIconAsset(req, pool, { ownerId, iconId }) {
  if (activeAppIconUploads >= 3) {
    throw mediaError(429, 'UPLOAD_BUSY', 'Too many icon images are uploading. Try again shortly.');
  }
  if (!['classic-green', 'black', 'white', 'special', 'promotional'].includes(iconId)) {
    throw mediaError(400, 'INVALID_ICON_ID', 'Choose a supported TEKO icon variant.');
  }
  activeAppIconUploads += 1;
  let upload;
  let storageKey;
  try {
    const mimeType = assertImageMimeType(req);
    const extension = MIME_EXTENSIONS[mimeType];
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    storageKey = `${year}/${month}/${randomUUID()}.${extension}`;
    upload = await receiveValidatedImage(req, {
      kind: 'public',
      storageKey,
      mimeType,
      maxBytes: MAX_APP_ICON_BYTES,
      fileMode: 0o644,
      directoryMode: 0o755,
    });
    const id = `media-${randomUUID()}`;
    const url = publicMediaUrl(storageKey, upload.storageProvider);
    await pool.query(
      `INSERT INTO teko_media_assets
         (id, owner_id, storage_key, public_url, mime_type, byte_size, is_private, storage_provider, data)
       VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8::jsonb)`,
      [id, ownerId, storageKey, url, mimeType, upload.stored.byteSize, upload.storageProvider,
        JSON.stringify({ purpose: 'app_icon_library', iconId, checksumSha256: upload.stored.checksumSha256 })],
    );
    return { id, url, mimeType, byteSize: upload.stored.byteSize };
  } catch (error) {
    if (storageKey) await cleanupImageStorage('public', storageKey, upload).catch(() => {});
    throw error;
  } finally {
    activeAppIconUploads -= 1;
  }
}

async function uploadKycImage(req, pool, { ownerId, fileKind }) {
  const releaseSlot = acquireUploadSlot('kyc');
  let upload;
  let storageKey;
  try {
    const mimeType = assertImageMimeType(req);
    const extension = MIME_EXTENSIONS[mimeType];
    storageKey = `upload-${randomUUID()}/file-${randomUUID()}.${extension}`;
    upload = await receiveValidatedImage(req, {
      kind: 'kyc',
      storageKey,
      mimeType,
      maxBytes: MAX_KYC_UPLOAD_BYTES,
      fileMode: 0o600,
      directoryMode: 0o700,
    });
    const id = `media-${randomUUID()}`;
    await pool.query(
      `INSERT INTO teko_media_assets
        (id, owner_id, storage_key, public_url, mime_type, byte_size, is_private, storage_provider, data)
       VALUES ($1, $2, $3, NULL, $4, $5, true, $6, $7::jsonb)`,
      [id, ownerId, storageKey, mimeType, upload.stored.byteSize, upload.storageProvider,
        JSON.stringify({ purpose: 'seller_kyc_upload', fileKind, checksumSha256: upload.stored.checksumSha256 })],
    );
    return { id, mimeType, byteSize: upload.stored.byteSize };
  } catch (error) {
    if (storageKey) await cleanupImageStorage('kyc', storageKey, upload).catch(() => {});
    throw error;
  } finally {
    releaseSlot();
  }
}

async function attachProductMedia(client, { ownerId, shopId, productId, assetIds }) {
  const ids = validateProductMediaIds(assetIds);
  const result = await client.query(
    `SELECT id, storage_key, public_url, mime_type, storage_provider
       FROM teko_media_assets
      WHERE id = ANY($1::text[])
        AND owner_id = $2
        AND shop_id = $3
        AND is_private = false
        AND data->>'purpose' = 'product_image'
        AND (product_id IS NULL OR product_id = $4)
      FOR UPDATE`,
    [ids, ownerId, shopId, productId],
  );
  if (result.rowCount !== ids.length || result.rows.some((row) => !row.public_url)) {
    throw mediaError(400, 'INVALID_PRODUCT_MEDIA', 'One or more product photos are missing or belong to another seller.');
  }
  const byId = new Map(result.rows.map((row) => [row.id, row]));
  const ordered = ids.map((id) => byId.get(id));
  const removed = await client.query(
    `DELETE FROM teko_media_assets
      WHERE product_id = $1
        AND owner_id = $2
        AND data->>'purpose' = 'product_image'
        AND NOT (id = ANY($3::text[]))
       RETURNING storage_key, storage_provider`,
    [productId, ownerId, ids],
  );
  await client.query(
    `UPDATE teko_media_assets
        SET product_id = $4
      WHERE id = ANY($1::text[])
        AND owner_id = $2
        AND shop_id = $3
        AND is_private = false`,
    [ids, ownerId, shopId, productId],
  );
  const urls = ordered.map((row) => row.public_url);
  return {
    ids,
    urls,
    mimeTypes: ordered.map((row) => row.mime_type),
    removedStorageKeys: removed.rows.map((row) => ({
      storageKey: row.storage_key,
      storageProvider: row.storage_provider || 'local',
    })),
  };
}

function productDataWithMedia(data, media) {
  return {
    ...data,
    image: media.urls[0],
    images: media.urls,
    gallery: media.urls,
    mediaAssetIds: media.ids,
    imageMimeTypes: media.mimeTypes,
  };
}

async function removeProductMediaFiles(storageKeys) {
  for (const item of storageKeys || []) {
    const storageKey = typeof item === 'string' ? item : item.storageKey;
    const storageProvider = typeof item === 'string' ? 'local' : item.storageProvider || 'local';
    if (!isSafeProductStorageKey(storageKey)) continue;
    if (storageProvider === 'r2' || storageProvider === 'local_r2') {
      await deleteR2Object('public', storageKey);
      await fs.unlink(localImagePath('public', storageKey)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    } else if (storageProvider === 'local') {
      await fs.unlink(localImagePath('public', storageKey)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    } else {
      throw mediaError(503, 'MEDIA_STORAGE_PROVIDER_INVALID', 'Public image storage is not configured.');
    }
  }
}

async function purgeExpiredStagedMedia(pool) {
  const client = await pool.connect();
  const removed = [];
  try {
    await client.query('BEGIN');
    const mediaSchema = await client.query(
      `SELECT to_regclass('public.teko_home_banners') IS NOT NULL AS banners_available,
              to_regclass('public.teko_app_icon_catalog') IS NOT NULL AS icons_available`,
    );
    const allowedMediaPurposes = ['product_image', 'shop_logo', 'shop_banner', 'seller_kyc_upload'];
    const mediaReferenceFilters = [];
    mediaReferenceFilters.push(`(data->>'purpose' <> 'shop_logo' OR NOT EXISTS (
      SELECT 1 FROM teko_shops s
       WHERE s.id = teko_media_assets.shop_id
         AND s.owner_id = teko_media_assets.owner_id
         AND s.data #>> '{logo,mediaAssetId}' = teko_media_assets.id
    ))`);
    mediaReferenceFilters.push(`(data->>'purpose' <> 'shop_banner' OR NOT EXISTS (
      SELECT 1 FROM teko_shops s
       WHERE s.id = teko_media_assets.shop_id
         AND s.owner_id = teko_media_assets.owner_id
         AND s.data #>> '{banner,mediaAssetId}' = teko_media_assets.id
    ))`);
    if (mediaSchema.rows[0]?.banners_available) {
      allowedMediaPurposes.push('home_promotion_banner');
      mediaReferenceFilters.push(`(data->>'purpose' <> 'home_promotion_banner' OR NOT EXISTS (
        SELECT 1 FROM teko_home_banners b WHERE b.image_asset_id = teko_media_assets.id
      ))`);
    }
    if (mediaSchema.rows[0]?.icons_available) {
      allowedMediaPurposes.push('app_icon_library');
      mediaReferenceFilters.push(`(data->>'purpose' <> 'app_icon_library' OR NOT EXISTS (
        SELECT 1 FROM teko_app_icon_catalog icon WHERE icon.preview_asset_id = teko_media_assets.id
      ))`);
    }
    const purposeList = allowedMediaPurposes.map((purpose) => `'${purpose}'`).join(', ');
    const bannerCleanupFilter = `data->>'purpose' IN (${purposeList})
      AND ${mediaReferenceFilters.length ? mediaReferenceFilters.join(' AND ') : 'true'}`;
    const expired = await client.query(
      `SELECT id, storage_key, is_private, storage_provider, data->>'purpose' AS purpose
         FROM teko_media_assets
        WHERE product_id IS NULL
          AND ${bannerCleanupFilter}
          AND created_at < now() - interval '24 hours'
        ORDER BY created_at ASC
        LIMIT 100
        FOR UPDATE SKIP LOCKED`,
    );
    for (const row of expired.rows) {
      try {
        if (row.is_private) {
          await removeKycFiles([{
            storageKey: row.storage_key,
            storageProvider: row.storage_provider || 'local',
          }]);
        } else {
          await removeProductMediaFiles([{
            storageKey: row.storage_key,
            storageProvider: row.storage_provider || 'local',
          }]);
        }
        await client.query('DELETE FROM teko_media_assets WHERE id = $1', [row.id]);
        removed.push(row.id);
      } catch (error) {
        console.warn('Staged media cleanup skipped an asset:', String(error.message || 'unknown error').slice(0, 160));
      }
    }
    await client.query('COMMIT');
    await client.query(
      `DELETE FROM teko_home_banner_event_keys
        WHERE created_at < now() - interval '30 days'`,
    ).catch(() => {});
    return removed.length;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  MAX_APP_UPDATE_BANNER_BYTES,
  MAX_APP_ICON_BYTES,
  MAX_HOME_BANNER_BYTES,
  MAX_KYC_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_SHOP_LOGO_BYTES,
  MAX_SHOP_BANNER_BYTES,
  attachProductMedia,
  imageSignatureMatches,
  localImagePath,
  normalizeImageMimeType,
  productDataWithMedia,
  publicMediaUrl,
  purgeExpiredStagedMedia,
  readSellerProductImagesForAi,
  removeProductMediaFiles,
  uploadAppUpdateBanner,
  uploadAppIconAsset,
  uploadHomeBannerImage,
  uploadKycImage,
  uploadSellerPublicImage,
  validateShopLogoAsset,
  validateShopBannerAsset,
  validateProductMediaIds,
};
