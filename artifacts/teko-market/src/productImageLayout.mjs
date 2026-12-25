export const MIN_PRODUCT_IMAGE_ASPECT_RATIO = 0.8;
export const MAX_PRODUCT_IMAGE_ASPECT_RATIO = 1.85;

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
