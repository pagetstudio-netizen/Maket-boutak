export const DIGITAL_STORE_CATEGORY = 'Produits digitaux';

export const DIGITAL_PRODUCT_FORMATS = [
  { value: 'ebook', label: 'E-book' },
  { value: 'pdf', label: 'Fichier PDF' },
  { value: 'course', label: 'Formation' },
  { value: 'other', label: 'Autre fichier' },
];

export const MAX_DIGITAL_FILE_BYTES = 100 * 1024 * 1024;
export const DIGITAL_FILE_EXTENSIONS = ['pdf', 'epub', 'zip', 'mp4', 'mp3', 'pptx', 'docx'];

export function validateDigitalFile(file) {
  if (!file?.name) return 'Le fichier sélectionné ne peut pas être lu.';
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!DIGITAL_FILE_EXTENSIONS.includes(extension)) {
    return 'Formats acceptés : PDF, EPUB, ZIP, MP4, MP3, PPTX ou DOCX.';
  }
  if (Number(file.size) > MAX_DIGITAL_FILE_BYTES) return 'Le fichier ne doit pas dépasser 100 Mo.';
  return null;
}

export function formatFileSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0) return 'Taille inconnue';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}
