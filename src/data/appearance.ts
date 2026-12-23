export const themes = {
  store: 'Video Store',
  light: 'Home Cinema Light',
  dark: 'Home Cinema Dark'
} as const;
export type Theme = keyof typeof themes;

export function themePreference(value: unknown): Theme {
  return value === 'light' || value === 'dark' ? value : 'store';
}

export function brandName(preference: unknown, configuredName: string): string {
  return preference === 'server' && configuredName.trim() ? configuredName.trim().slice(0, 64) : 'RetroFin';
}
