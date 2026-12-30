import { PLATFORM_OPTIONS, getPlatformOptions, sortPlatforms } from './platforms';

describe('platforms', () => {
  it('układa platformy w kolejności listy, a nieznane daje na koniec', () => {
    expect(sortPlatforms(['PS5', 'Nintendo Switch 2', 'PC'])).toEqual([
      'PC',
      'Nintendo Switch 2',
      'PS5',
    ]);
    expect(sortPlatforms([])).toEqual([]);
  });

  it('dodaje do opcji tylko platformy spoza listy', () => {
    expect(getPlatformOptions(['PC'])).toEqual(PLATFORM_OPTIONS);
    expect(getPlatformOptions(['PC', 'PS5'])).toEqual([
      ...PLATFORM_OPTIONS,
      { label: 'PS5', value: 'PS5' },
    ]);
  });
});
