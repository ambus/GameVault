/**
 * Zamienia wartość pola okładki (URL lub Base64) na poprawny adres obrazu.
 * Zwraca pusty string, gdy wartość nie pasuje do żadnego obsługiwanego formatu.
 */
export function resolveImageUrl(value: unknown): string {
  if (!value || typeof value !== 'string') {
    return '';
  }

  const trimmedValue = value.trim();

  if (
    trimmedValue.startsWith('http://') ||
    trimmedValue.startsWith('https://') ||
    trimmedValue.startsWith('//') ||
    trimmedValue.startsWith('data:image')
  ) {
    return trimmedValue;
  }

  // Base64 bez prefiksu (JPEG lub PNG)
  if (trimmedValue.startsWith('/9j/') || trimmedValue.startsWith('iVBORw0KGgo')) {
    const mimeType = trimmedValue.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
    return `data:${mimeType};base64,${trimmedValue}`;
  }

  return '';
}

const COVER_MAX_SIZE_PX = 600;
const COVER_JPEG_QUALITY = 0.8;
/** Formaty, z których serwer Appwrite robi miniatury (np. z AVIF zwraca tylko ikonę pliku). */
const PREVIEWABLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export class UnsupportedImageError extends Error {
  constructor() {
    super('Nieobsługiwany format obrazu');
    this.name = 'UnsupportedImageError';
  }
}

export function isPreviewableImageType(mimeType: string): boolean {
  return PREVIEWABLE_IMAGE_TYPES.has(mimeType.toLowerCase());
}

/**
 * Wczytuje plik obrazu jako data URL okładki: zmniejsza go do 600 px i zapisuje jako JPEG.
 * Oryginał zostaje tylko wtedy, gdy jest mniejszy, a serwer umie zrobić z niego miniaturę.
 * Rzuca `UnsupportedImageError`, gdy przeglądarka nie odczyta obrazu w formacie bez miniatur.
 */
export async function readImageFileAsCoverDataUrl(file: File): Promise<string> {
  const originalDataUrl = await readFileAsDataUrl(file);
  const canKeepOriginal = isPreviewableImageType(file.type);

  let compressedDataUrl: string | null = null;
  try {
    compressedDataUrl = await toJpegDataUrl(originalDataUrl);
  } catch {
    // Przeglądarka nie odczytała obrazu — zostaje oryginał, jeśli serwer go obsłuży
  }

  if (!compressedDataUrl) {
    if (canKeepOriginal) {
      return originalDataUrl;
    }
    throw new UnsupportedImageError();
  }
  return canKeepOriginal && originalDataUrl.length <= compressedDataUrl.length
    ? originalDataUrl
    : compressedDataUrl;
}

/** Zmniejsza obraz do rozmiaru okładki i koduje jako JPEG; `null`, gdy nie ma czego rysować. */
async function toJpegDataUrl(dataUrl: string): Promise<string | null> {
  const image = await loadImage(dataUrl);
  const longerSide = Math.max(image.naturalWidth, image.naturalHeight);
  if (!longerSide) {
    return null;
  }
  const scale = Math.min(1, COVER_MAX_SIZE_PX / longerSide);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);

  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  // JPEG nie ma przezroczystości — tło zamiast czarnych pól
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', COVER_JPEG_QUALITY);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Nie udało się odczytać obrazu'));
    image.src = src;
  });
}
