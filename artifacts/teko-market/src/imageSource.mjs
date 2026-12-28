export function getImageUri(image) {
  const candidate = typeof image === 'string'
    ? image
    : image?.uri || image?.image;
  if (typeof candidate !== 'string') return null;
  const uri = candidate.trim();
  return uri || null;
}
