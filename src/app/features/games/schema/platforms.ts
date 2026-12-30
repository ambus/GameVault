import { DynamicFieldOption } from '../../shared/dynamic-form/dynamic-form.types';

/** Platformy do wyboru w formularzu i filtrach gier; w tej kolejności pokazujemy platformy gry. */
export const PLATFORM_OPTIONS: DynamicFieldOption[] = [
  { label: 'PC', value: 'PC' },
  { label: 'Mac', value: 'Mac' },
  { label: 'Nintendo Switch', value: 'Nintendo Switch' },
  { label: 'Nintendo Switch 2', value: 'Nintendo Switch 2' },
];

const KNOWN_PLATFORMS = PLATFORM_OPTIONS.map((option) => String(option.value));

/** Kolejność jak w `PLATFORM_OPTIONS`, a nie kolejność klikania; platformy spoza listy na końcu. */
export function sortPlatforms(platforms: readonly string[]): string[] {
  return [
    ...KNOWN_PLATFORMS.filter((platform) => platforms.includes(platform)),
    ...platforms.filter((platform) => !KNOWN_PLATFORMS.includes(platform)),
  ];
}

/** Opcje pola uzupełnione o platformy gry spoza listy (np. PS5 z listy życzeń). */
export function getPlatformOptions(platforms: readonly string[]): DynamicFieldOption[] {
  return [
    ...PLATFORM_OPTIONS,
    ...platforms
      .filter((platform) => !KNOWN_PLATFORMS.includes(platform))
      .map((platform) => ({ label: platform, value: platform })),
  ];
}
