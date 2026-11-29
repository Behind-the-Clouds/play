export type ThemeMode = 'wine' | 'gold' | 'custom';
export type Palette = { background: string; accent: string; text: string };
export type Theme = { mode: ThemeMode; custom: Palette; hearts: boolean };

export const winePalette: Palette = { background: '#43010E', accent: '#F980FF', text: '#FFE9F4' };
export const defaultTheme = (): Theme => ({ mode: 'wine', custom: { ...winePalette }, hearts: true });

export function validateTheme(value: unknown): Theme {
  if (value === undefined) return defaultTheme();
  const theme = value as Theme;
  if (!theme || !['wine', 'gold', 'custom'].includes(theme.mode) || typeof theme.hearts !== 'boolean'
    || !theme.custom || !(['background', 'accent', 'text'] as const).every(key => /^#[0-9a-f]{6}$/i.test(theme.custom[key]))) {
    throw new Error('主题配置无效，请使用六位十六进制颜色。');
  }
  const { background, accent, text } = theme.custom;
  return { mode: theme.mode, custom: { background, accent, text }, hearts: theme.hearts };
}
