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

/**
 * Wczytuje plik obrazu jako data URL, zmniejszając go do rozmiaru okładki.
 * Okładka trafia do dokumentu w Firestore, więc pełnowymiarowe zdjęcie
 * spowalniałoby wczytywanie całej listy gier.
 */
export async function readImageFileAsCoverDataUrl(file: File): Promise<string> {
  const originalDataUrl = await readFileAsDataUrl(file);

  try {
    const image = await loadImage(originalDataUrl);
    const longerSide = Math.max(image.naturalWidth, image.naturalHeight);
    if (!longerSide) {
      return originalDataUrl;
    }
    const scale = Math.min(1, COVER_MAX_SIZE_PX / longerSide);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);

    const context = canvas.getContext('2d');
    if (!context) {
      return originalDataUrl;
    }
    // JPEG nie ma przezroczystości — tło zamiast czarnych pól
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const compressedDataUrl = canvas.toDataURL('image/jpeg', COVER_JPEG_QUALITY);
    return compressedDataUrl.length < originalDataUrl.length ? compressedDataUrl : originalDataUrl;
  } catch {
    // Format nieobsługiwany przez przeglądarkę — zapisujemy oryginał
    return originalDataUrl;
  }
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
