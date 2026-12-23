export const themes = {
  store: 'Video Store',
  collector: 'Modern Collector',
  theater: 'Private Theater'
} as const;
export type Theme = keyof typeof themes;

export function themePreference(value: unknown): Theme {
  if (value === 'light' || value === 'collector') return 'collector';
  if (value === 'dark' || value === 'theater') return 'theater';
  return 'store';
}

export function brandName(preference: unknown, configuredName: string): string {
  return preference === 'server' && configuredName.trim() ? configuredName.trim().slice(0, 64) : 'RetroFin';
}
