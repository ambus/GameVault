import { getStoreLabel, getVersionLabel, isCompleted, withPlatforms } from './games.utils';

describe('games.utils', () => {
  it('czyta platformę gry zapisanej przed wprowadzeniem kilku platform', () => {
    expect(withPlatforms({ id: '1', platform: 'PC' })).toEqual({ id: '1', platforms: ['PC'] });
    expect(withPlatforms({ id: '1', platform: 'PC', platforms: [] }).platforms).toEqual(['PC']);
    expect(withPlatforms({ id: '1', platform: null }).platforms).toEqual([]);
  });

  it('woli listę platform od starej kolumny', () => {
    const game = withPlatforms({ id: '1', platform: 'PC', platforms: ['Mac', 'Nintendo Switch'] });

    expect(game).toEqual({ id: '1', platforms: ['Mac', 'Nintendo Switch'] });
  });

  it('uznaje za ukończoną także grę bez statusu, ale z datą ukończenia', () => {
    expect(isCompleted({ status: 'completed' })).toBe(true);
    expect(isCompleted({ completionDate: '2024-01-01' })).toBe(true);
    expect(isCompleted({ status: 'on_hold', completionDate: '2024-01-01' })).toBe(false);
  });

  it('pokazuje nazwy z formularza, a nieznane wartości bez zmian', () => {
    expect(getVersionLabel('subscription')).toBe('Abonament / Usługa');
    expect(getStoreLabel('itch')).toBe('itch');
    expect(getStoreLabel(null)).toBe('');
  });
});
