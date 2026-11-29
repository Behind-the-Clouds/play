import { useId, useState } from 'react';
import { measureUnits, penaltyTriggerLimit, type Measure, type Option } from './engine';
import { materialDrawCount, materialPathLabel, materialPools, type MaterialDrawSettings } from './materials';

const materialPaths = [...materialPools.keys()];

function MaterialChoices({ selected, settings, onChange }: {
  selected: string[];
  settings?: MaterialDrawSettings;
  onChange: (patch: Pick<Option, 'materials' | 'materialDraw'>) => void;
}) {
  const [open, setOpen] = useState(false);
  const unavailable = selected.filter(path => !materialPools.has(path));
  const mode = settings?.mode ?? 'each';
  function toggle(path: string, checked: boolean) {
    const materials = checked ? [...selected, path] : selected.filter(item => item !== path);
    const counts = Object.fromEntries(Object.entries(settings?.counts ?? {}).filter(([key]) => materials.includes(key)));
    onChange({ materials, materialDraw: settings && materials.length ? { mode, counts } : undefined });
  }
  return <details className="material-choices" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>素材类别{selected.length ? ` · 已选 ${selected.length} 项` : ''}</summary>
    {open && <>
      <p className="field-hint">勾选需要用到的素材池。每类默认抽一条，同一轮内素材不会重复。</p>
      {!!selected.length && <div className="material-rules">
        {selected.length > 1 && <label>抽取方式<select value={mode} onChange={event => onChange({ materialDraw: { ...settings, mode: event.target.value === 'one' ? 'one' : 'each' } })}>
          <option value="each">每类都抽</option>
          <option value="one">随机选一类</option>
        </select></label>}
        {selected.map(path => <label key={path}>{materialPathLabel(path)} · 抽取条数
          <input type="number" min={1} step={1} value={materialDrawCount(settings, path) || ''}
            onChange={event => onChange({ materialDraw: { mode, counts: { ...settings?.counts, [path]: Number(event.target.value) } } })}/>
        </label>)}
      </div>}
      <div className="material-checklist">
        {[...materialPaths, ...unavailable].map(path => <label key={path} title={path}>
          <input type="checkbox" checked={selected.includes(path)} onChange={event => toggle(path, event.target.checked)}/>
          <span>{materialPathLabel(path)}{!materialPools.has(path) && '（暂无素材）'}</span>
        </label>)}
        {!materialPaths.length && !unavailable.length && <p className="field-hint">素材库中暂无可选类别。</p>}
      </div>
    </>}
  </details>;
}

export function CardOptionEditor({ option, label, allowPenalty, onChange, onRemove }: {
  option: Option;
  label: string;
  allowPenalty: boolean;
  onChange: (patch: Partial<Option>) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const { measure, restrictions, materials, materialDraw, penaltyTrigger } = option;
  const setMeasure = (value: string) => {
    onChange({ measure: value ? { min: measure?.min ?? 1, max: measure?.max ?? 3, unit: value as Measure['unit'] } : undefined });
  };
  const restrictionCount = restrictions?.filter(line => line.trim()).length ?? 0;
  const details = [measure && `${measure.min}–${measure.max} ${measure.unit}`, restrictionCount > 0 && `${restrictionCount} 条限制`, materials?.length && `${materials.length} 类素材`, penaltyTrigger?.trim() && '有惩罚条件'].filter(Boolean).join(' · ');

  return <div className="option-editor">
    <div className="option-row">
      <input aria-label={`启用${label}`} type="checkbox" checked={option.enabled} onChange={e => onChange({ enabled: e.target.checked })}/>
      <textarea aria-label={`${label}内容`} rows={3} value={option.text} maxLength={500} onChange={e => onChange({ text: e.target.value })}/>
      <input aria-label={`${label}权重`} type="number" min="0" max="1000000" step="any" value={option.weight} onChange={e => onChange({ weight: Number(e.target.value) })}/>
      <button aria-label={`删除${label}`} onClick={onRemove}>×</button>
    </div>
    <details className="option-details">
      <summary>{allowPenalty ? '次数、限制、素材与惩罚条件' : '次数、限制与素材'}
        {details && <small>{details}</small>}
      </summary>
      <div className="measure-fields">
        <label htmlFor={`${id}-unit`}>抽取项目<select id={`${id}-unit`} value={measure?.unit ?? ''} onChange={e => setMeasure(e.target.value)}>
          <option value="">无</option>
          {measureUnits.map(unit => <option key={unit} value={unit}>{unit === '次' ? '次数（次）' : `时长（${unit}）`}</option>)}
        </select></label>
        {measure && <>
          <label>最小值<input type="number" min={1} max={10000} step={1} value={measure.min || ''} onChange={e => onChange({ measure: { ...measure, min: Number(e.target.value) } })}/></label>
          <label>最大值<input type="number" min={1} max={10000} step={1} value={measure.max || ''} onChange={e => onChange({ measure: { ...measure, max: Number(e.target.value) } })}/></label>
        </>}
      </div>
      <label className="restrictions-input">额外限制
        <textarea rows={3} value={restrictions?.join('\n') ?? ''} onChange={e => onChange({ restrictions: e.target.value.split('\n') })} placeholder={'每行一条，抽取时随机选一条。\n可加入「无额外限制」作为候选。'}/>
      </label>
      <MaterialChoices selected={materials ?? []} settings={materialDraw} onChange={onChange}/>
      {allowPenalty && <label className="restrictions-input">惩罚触发条件
        <textarea rows={2} maxLength={penaltyTriggerLimit} value={penaltyTrigger ?? ''} onChange={e => onChange({ penaltyTrigger: e.target.value })} placeholder="例如：被动方抢答或用了禁词。"/>
      </label>}
    </details>
  </div>;
}
