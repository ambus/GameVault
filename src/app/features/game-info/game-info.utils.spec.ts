import { describeCandidate, getDetails, getSummaryParts } from './game-info.utils';

const hades = {
  id: 1,
  name: 'Hades II',
  criticScore: 93,
  criticCount: 4,
  playerScore: 89,
  playerCount: 185,
  hoursExtra: 39.5,
  hoursFull: 87.5,
};

describe('game-info.utils', () => {
  it('składa krótkie podsumowanie na kartę', () => {
    expect(getSummaryParts(hades)).toEqual(['Recenzenci 93', 'Gracze 89', 'ok. 39,5 h']);
  });

  it('pomija brakujące dane i bierze najlepszy dostępny czas', () => {
    expect(getSummaryParts({ id: 1, name: 'A', playerScore: 70, hoursFull: 12 })).toEqual([
      'Gracze 70',
      'ok. 12 h',
    ]);
    expect(getSummaryParts({ id: 1, name: 'A' })).toEqual([]);
    expect(getSummaryParts(null)).toEqual([]);
  });

  it('w szczegółach podaje liczbę ocen i wszystkie czasy', () => {
    expect(getDetails(hades)).toEqual([
      { label: 'Recenzenci', value: '93/100', note: 'recenzji: 4' },
      { label: 'Gracze', value: '89/100', note: 'ocen: 185' },
      { label: 'Fabuła i dodatki', value: '39,5 h' },
      { label: 'Na 100%', value: '87,5 h' },
    ]);
  });

  it('opisuje grę z wyszukiwarki rokiem, rodzajem i platformami', () => {
    expect(
      describeCandidate({
        id: 1,
        name: 'Blood and Wine',
        first_release_date: 1464652800,
        game_type: 2,
        platforms: [6, 130, 999],
      }),
    ).toBe('2016 · dodatek · PC, Switch');
    expect(describeCandidate({ id: 1, name: 'X' })).toBe('rok nieznany');
  });
});
