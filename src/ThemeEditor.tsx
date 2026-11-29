import { winePalette, type Palette, type Theme, type ThemeMode } from './themes';

const themes: {mode: ThemeMode; name: string; background: string; accent: string}[] = [
  { mode: 'wine', name: '酒红粉', background: winePalette.background, accent: winePalette.accent },
  { mode: 'gold', name: '暗金', background: '#100E0D', accent: '#E4C996' },
  { mode: 'custom', name: '自定义', background: '', accent: '' },
];
const colorFields: [keyof Palette, string][] = [['background', '背景'], ['accent', '边框与强调色'], ['text', '正文']];

export function ThemeEditor({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  return <div className="theme-editor" role="tabpanel">
    <div className="theme-choices" role="group" aria-label="主题">
      {themes.map(({ mode, name, background, accent }) => <button type="button" key={mode} aria-pressed={theme.mode === mode}
        onClick={() => onChange({ ...theme, mode })}>
        <span aria-hidden="true" className="theme-swatch" style={{ background: mode === 'custom' ? theme.custom.background : background, borderColor: mode === 'custom' ? theme.custom.accent : accent }}/>{name}
      </button>)}
    </div>
    {theme.mode === 'custom' && <div className="custom-palette">
      {colorFields.map(([key, label]) => <label key={key}>
        <span>{label}</span><input type="color" value={theme.custom[key]} onInput={e => onChange({ ...theme, custom: { ...theme.custom, [key]: e.currentTarget.value } })}/>
        <code>{theme.custom[key].toUpperCase()}</code>
      </label>)}
      <button type="button" className="text-button" onClick={() => onChange({ ...theme, custom: { ...winePalette } })}>恢复酒红粉配色</button>
    </div>}
    <label className="show-labels-choice"><input type="checkbox" checked={theme.hearts} onChange={e => onChange({ ...theme, hearts: e.target.checked })}/>点击与揭晓时显示爱心</label>
  </div>;
}
