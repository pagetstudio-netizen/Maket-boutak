export const MIN_PRODUCT_IMAGE_ASPECT_RATIO = 0.8;
export const MAX_PRODUCT_IMAGE_ASPECT_RATIO = 1.85;

export function getProductImageGallery(product) {
  const images = Array.isArray(product?.images) ? product.images : [];
  const gallery = Array.isArray(product?.gallery) ? product.gallery : [];
  const primaryImage = images[0] || product?.image || gallery[0];
  const candidates = [primaryImage, ...images, product?.image, ...gallery];
  const seen = new Set();
  return candidates.filter((source) => {
    if (!source) return false;
    const key = typeof source === 'object' && typeof source.uri === 'string'
      ? `uri:${source.uri}`
      : source;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function boundedProductImageAspectRatio(width, height) {
  const imageWidth = Number(width);
  const imageHeight = Number(height);
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth <= 0 || imageHeight <= 0) {
    return null;
  }
  return Math.min(
    MAX_PRODUCT_IMAGE_ASPECT_RATIO,
    Math.max(MIN_PRODUCT_IMAGE_ASPECT_RATIO, imageWidth / imageHeight),
  );
}

export function getProductImageAspectRatio(product, index = 0) {
  const dimensions = Array.isArray(product?.imageDimensions)
    ? product.imageDimensions[index]
    : null;
  if (!dimensions || typeof dimensions !== 'object') return null;
  return boundedProductImageAspectRatio(dimensions.width, dimensions.height);
}

export function getProductImageFrameHeight(width, aspectRatio, { minHeight = 210, maxHeight = 380 } = {}) {
  const frameWidth = Number(width);
  const ratio = Number(aspectRatio);
  if (!Number.isFinite(frameWidth) || frameWidth <= 0 || !Number.isFinite(ratio) || ratio <= 0) return null;
  return Math.min(maxHeight, Math.max(minHeight, frameWidth / ratio));
}
