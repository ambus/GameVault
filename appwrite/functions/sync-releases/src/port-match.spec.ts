import { describe, expect, it } from 'vitest';
import { isSameGame } from './port-match';

describe('isSameGame', () => {
  it('dopasowuje ten sam tytuł bez względu na interpunkcję i wielkość liter', () => {
    expect(isSameGame('Hollow Knight Silksong', 'Hollow Knight: Silksong')).toBe(true);
    expect(isSameGame("baldur's gate 3", 'Baldur’s Gate 3')).toBe(true);
    expect(isSameGame('Stardew Valley', 'Stardew Valley™')).toBe(true);
  });

  it('dopasowuje wydanie Nintendo Switch 2 Edition', () => {
    expect(isSameGame('Hollow Knight', 'Hollow Knight – Nintendo Switch 2 Edition')).toBe(true);
  });

  it('dopasowuje wydanie z dopiskiem edycji', () => {
    expect(isSameGame('Cyberpunk 2077', 'Cyberpunk 2077: Ultimate Edition')).toBe(true);
    expect(isSameGame('Death Stranding', "DEATH STRANDING DIRECTOR'S CUT")).toBe(true);
    expect(isSameGame('The Witcher 3', 'The Witcher 3: Wild Hunt – Complete Edition')).toBe(true);
    expect(isSameGame('Elden Ring', 'ELDEN RING Tarnished Edition')).toBe(true);
  });

  it('nie dopasowuje kontynuacji ani innych gier z serii', () => {
    expect(isSameGame('Hades', 'Hades II')).toBe(false);
    expect(isSameGame('Hades', 'Hades II – Nintendo Switch 2 Edition')).toBe(false);
    expect(isSameGame('Hollow Knight', 'Hollow Knight: Silksong')).toBe(false);
    expect(isSameGame('Dead Cells', 'Dead Cells 2: Deluxe Edition')).toBe(false);
    expect(isSameGame("Baldur's Gate 3", "Baldur's Gate and Baldur's Gate II: Enhanced Editions")).toBe(
      false,
    );
  });

  it('nie dopasowuje dłuższego tytułu, który tylko zaczyna się od obserwowanego', () => {
    expect(isSameGame('Ori', 'Ori and the Blind Forest: Definitive Edition')).toBe(false);
  });

  it('pomija pusty tytuł', () => {
    expect(isSameGame('™', 'Anything')).toBe(false);
  });
});
