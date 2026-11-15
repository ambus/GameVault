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
