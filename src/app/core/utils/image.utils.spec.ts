import { isPreviewableImageType, resolveImageUrl } from './image.utils';

describe('image.utils', () => {
  it('powinien uznać za obsługiwane formaty, z których serwer robi miniatury', () => {
    expect(['image/jpeg', 'image/png', 'image/gif', 'image/webp'].every(isPreviewableImageType)).toBe(true);
  });

  it('nie powinien uznać AVIF ani HEIC za obsługiwane', () => {
    expect(isPreviewableImageType('image/avif')).toBe(false);
    expect(isPreviewableImageType('image/heic')).toBe(false);
  });

  it('powinien dodać prefiks data URL do base64 JPEG bez prefiksu', () => {
    expect(resolveImageUrl('/9j/abc')).toBe('data:image/jpeg;base64,/9j/abc');
  });
});
