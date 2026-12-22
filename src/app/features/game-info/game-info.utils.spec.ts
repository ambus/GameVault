import {
  describeCandidate,
  describeInfo,
  formatCount,
  getPlaytimes,
  getScores,
  getScoreTier,
  getSummary,
} from './game-info.utils';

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
    expect(getSummary(hades)).toEqual({
      scores: [
        { label: 'Recenzenci', score: 93, tier: 'high', note: '4 recenzje' },
        { label: 'Gracze', score: 89, tier: 'high', note: '185 ocen' },
      ],
      hours: '39,5 h',
    });
  });

  it('pomija brakujące dane i bierze najlepszy dostępny czas', () => {
    expect(getSummary({ id: 1, name: 'A', playerScore: 70, hoursFull: 12 })).toEqual({
      scores: [{ label: 'Gracze', score: 70, tier: 'mid', note: '0 ocen' }],
      hours: '12 h',
    });
    expect(getSummary({ id: 1, name: 'A', criticScore: 40 })?.hours).toBeNull();
    expect(getSummary({ id: 1, name: 'A' })).toBeNull();
    expect(getSummary(null)).toBeNull();
  });

  it('dzieli oceny na dobre, przeciętne i słabe', () => {
    expect([100, 75, 74, 50, 49, 0].map(getScoreTier)).toEqual([
      'high',
      'high',
      'mid',
      'mid',
      'low',
      'low',
    ]);
  });

  it('odmienia liczbę ocen', () => {
    const forms: [string, string, string] = ['ocena', 'oceny', 'ocen'];
    expect([1, 2, 4, 5, 12, 22, 25, 1500].map((count) => formatCount(count, forms))).toEqual([
      '1 ocena',
      '2 oceny',
      '4 oceny',
      '5 ocen',
      '12 ocen',
      '22 oceny',
      '25 ocen',
      '1500 ocen',
    ]);
  });

  it('porównuje czasy przejścia z najdłuższym', () => {
    expect(getPlaytimes({ ...hades, hoursMain: 2 })).toEqual([
      { label: 'Sama fabuła', value: '2 h', share: 4 },
      { label: 'Fabuła i dodatki', value: '39,5 h', share: 45 },
      { label: 'Na 100%', value: '87,5 h', share: 100 },
    ]);
    expect(getPlaytimes({ id: 1, name: 'A' })).toEqual([]);
  });

  it('opisuje wszystkie dane w podpowiedzi', () => {
    expect(describeInfo(hades)).toBe(
      [
        'Recenzenci: 93/100 (4 recenzje)',
        'Gracze: 89/100 (185 ocen)',
        'Fabuła i dodatki: 39,5 h',
        'Na 100%: 87,5 h',
      ].join('\n'),
    );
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
