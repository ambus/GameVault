import { describe, expect, it } from 'vitest';
import { GameCandidate, getBaseName, isTypo, normalizeName, rankCandidates } from './game-match';

const SWITCH = 130;
const SWITCH_2 = 508;

function match(
  title: string,
  candidates: GameCandidate[],
  platforms?: string[],
  isDlc = false,
): string | null {
  return rankCandidates({ title, platforms, isDlc }, candidates)[0]?.name ?? null;
}

describe('game-match', () => {
  it('normalizuje tytuły', () => {
    expect(normalizeName('Wiedźmin 3: Dziki Gon')).toBe('wiedzmin 3 dziki gon');
    expect(normalizeName('Łowca™ & Spółka')).toBe(normalizeName('Lowca and Spolka'));
  });

  it('usuwa dopiski wydania i platformy', () => {
    expect(getBaseName('Cyberpunk 2077 ultimate edition')).toBe('cyberpunk 2077');
    expect(getBaseName("No Man's Sky - Nintendo Switch 2 Edition")).toBe('no mans sky');
    expect(getBaseName('Borderlands 2 Game of the Year Edition')).toBe('borderlands 2');
    expect(getBaseName('Super Meat Boy 3D NS2')).toBe('super meat boy 3d');
    expect(getBaseName('Big Walk PC')).toBe('big walk');
  });

  it('nie myli części serii', () => {
    const games = [
      { id: 1, name: 'Little Nightmares', rating_count: 900 },
      { id: 2, name: 'Little Nightmares II', rating_count: 700 },
      { id: 3, name: 'Little Nightmares III' },
    ];
    expect(match('Little Nightmares III', games)).toBe('Little Nightmares III');
    expect(match('Little Nightmares II', games)).toBe('Little Nightmares II');
    expect(match('Little Nightmares IV', games)).toBeNull();
    expect(match('Hollow Knight', [{ id: 1, name: 'Hollow Knight: Silksong' }])).toBeNull();
  });

  it('rozpoznaje numerowaną część z podtytułem lub przedrostkiem, ale nie inną grę z serii', () => {
    expect(
      match('Planet of Lana II', [{ id: 1, name: 'Planet of Lana II: Children of the Leaf' }]),
    ).not.toBeNull();
    expect(
      match('Civilization VII', [{ id: 1, name: "Sid Meier's Civilization VII" }]),
    ).not.toBeNull();
    expect(match('Civilization VII', [{ id: 1, name: "Sid Meier's Civilization VI" }])).toBeNull();
    expect(
      match('Portal 2', [
        { id: 1, name: 'Portal 2: Songs' },
        { id: 2, name: 'Portal 2' },
      ]),
    ).toBe('Portal 2');
  });

  it('rozpoznaje tytuł po polskiej nazwie alternatywnej', () => {
    const witcher = {
      id: 1,
      name: 'The Witcher 3: Wild Hunt',
      alternative_names: [{ name: 'Wiedźmin 3: Dziki Gon' }],
    };
    expect(match('Wiedźmin 3: Dziki Gon', [witcher])).toBe('The Witcher 3: Wild Hunt');
  });

  it('wybaczy literówkę, ale nie inny numer', () => {
    expect(isTypo('the rouge prince of persia', 'the rogue prince of persia')).toBe(true);
    expect(isTypo('little nightmares ii', 'little nightmares iii')).toBe(false);
    expect(isTypo('hades', 'hadex')).toBe(false);
  });

  it('przy tym samym tytule wybiera właściwą platformę, a potem częściej ocenianą grę', () => {
    const games = [
      { id: 1, name: 'Portal', platforms: [6], rating_count: 3 },
      { id: 2, name: 'Portal', platforms: [6, SWITCH], rating_count: 2 },
      { id: 3, name: 'Portal', platforms: [SWITCH], rating_count: 3000 },
    ];
    expect(rankCandidates({ title: 'Portal', platforms: ['Nintendo Switch'] }, games)[0].id).toBe(3);
  });

  it('dla gry na kilku platformach wystarczy zgodność z jedną z nich', () => {
    const games = [
      { id: 1, name: 'Portal', platforms: [48], rating_count: 50 },
      { id: 2, name: 'Portal', platforms: [SWITCH_2], rating_count: 2 },
    ];
    const platforms = ['PC', 'Nintendo Switch 2'];
    expect(rankCandidates({ title: 'Portal', platforms }, games)[0].id).toBe(2);
    expect(rankCandidates({ title: 'Portal', platforms: ['nieznana'] }, games)[0].id).toBe(1);
  });

  it('dla DLC woli dodatek niż grę o tym samym tytule', () => {
    const games = [
      { id: 1, name: 'The Backstage', platforms: [SWITCH_2], game_type: 0 },
      { id: 2, name: 'The Backstage', platforms: [SWITCH_2], game_type: 1 },
    ];
    expect(rankCandidates({ title: 'The Backstage', isDlc: true }, games)[0].id).toBe(2);
    expect(rankCandidates({ title: 'The Backstage' }, games)[0].id).toBe(1);
  });
});
