import { DynamicFieldOption } from '../../shared/dynamic-form/dynamic-form.types';

/**
 * Gatunki gier: w bazie zapisujemy angielską wartość, a pokazujemy polską nazwę.
 * Istniejących wartości nie zmieniamy, bo mają je już zapisane gry.
 */
const GENRES: Record<string, string> = {
  Action: 'Akcja',
  'Action-Adventure': 'Akcja przygodowa',
  'Battle Royale': 'Battle royale',
  "Beat 'em up": "Beat 'em up",
  Fighting: 'Bijatyka',
  'City Builder': 'Budowanie miast',
  'Bullet Hell': 'Bullet hell',
  Detective: 'Detektywistyczna',
  'Extraction Shooter': 'Extraction shooter',
  FPS: 'FPS',
  'Hack and Slash': 'Hack and slash',
  Horror: 'Horror',
  'Immersive Sim': 'Immersive sim',
  Party: 'Imprezowa',
  Indie: 'Indie',
  'Interactive Movie': 'Interaktywny film',
  JRPG: 'jRPG',
  'Card Game': 'Karciana / deckbuilder',
  Puzzle: 'Logiczna',
  'Looter Shooter': 'Looter shooter',
  Metroidvania: 'Metroidvania',
  MMO: 'MMO',
  MOBA: 'MOBA',
  Narrative: 'Narracyjna',
  Platformer: 'Platformówka',
  '3D Platformer': 'Platformówka 3D',
  'Puzzle-Platformer': 'Platformówka logiczna',
  Adventure: 'Przygodowa',
  'Point-and-Click': 'Przygodowa point-and-click',
  Cozy: 'Przytulna (cozy)',
  Roguelike: 'Roguelike',
  Roguelite: 'Roguelite',
  RPG: 'RPG',
  'Action-RPG': 'RPG akcji',
  'Tactical RPG': 'RPG taktyczne',
  RTS: 'RTS',
  'Run and Gun': 'Run and gun',
  Rhythm: 'Rytmiczna',
  Sandbox: 'Sandbox',
  "Shoot 'em up": "Shoot 'em up",
  Stealth: 'Skradanka',
  Soulslike: 'Soulslike',
  Sports: 'Sportowa',
  Strategy: 'Strategia',
  '4X': 'Strategia 4X',
  'Turn-Based Strategy': 'Strategia turowa',
  Survival: 'Survival',
  'Survival Horror': 'Survival horror',
  'Life Simulation': 'Symulacja życia',
  Simulator: 'Symulator',
  'Walking Simulator': 'Symulator chodzenia',
  'Farming Sim': 'Symulator farmy',
  'Tower Defense': 'Tower defense',
  TPS: 'TPS',
  'Twin-Stick Shooter': 'Twin-stick shooter',
  'Visual Novel': 'Visual novel',
  'Kart Racing': 'Wyścigi gokartów',
  Racing: 'Wyścigowa',
  Management: 'Zarządzanie / tycoon',
  Arcade: 'Zręcznościowa',
};

/** Opcje alfabetycznie, z „Inny” na końcu */
export const GENRE_OPTIONS: DynamicFieldOption[] = [
  ...Object.entries(GENRES)
    .map(([value, label]) => ({ label, value }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pl')),
  { label: 'Inny', value: 'Other' },
];

const GENRE_LABELS = new Map(GENRE_OPTIONS.map(({ label, value }) => [String(value), label]));

/** Polska nazwa gatunku; nieznaną wartość zwraca bez zmian. */
export function getGenreLabel(genre: unknown): string {
  const value = String(genre ?? '');
  return GENRE_LABELS.get(value) ?? value;
}
