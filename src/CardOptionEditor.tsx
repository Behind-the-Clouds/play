import { useId } from 'react';
import { measureUnits, penaltyTriggerLimit, type Measure, type Option } from './engine';

export function CardOptionEditor({ option, label, allowPenalty, onChange, onRemove }: {
  option: Option;
  label: string;
  allowPenalty: boolean;
  onChange: (patch: Partial<Option>) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const { measure, restrictions, penaltyTrigger } = option;
  const setMeasure = (value: string) => {
    onChange({ measure: value ? { min: measure?.min ?? 1, max: measure?.max ?? 3, unit: value as Measure['unit'] } : undefined });
  };
  const restrictionCount = restrictions?.filter(line => line.trim()).length ?? 0;
  const details = [measure && `${measure.min}–${measure.max} ${measure.unit}`, restrictionCount > 0 && `${restrictionCount} 条限制`, penaltyTrigger?.trim() && '有惩罚条件'].filter(Boolean).join(' · ');

  return <div className="option-editor">
    <div className="option-row">
      <input aria-label={`启用${label}`} type="checkbox" checked={option.enabled} onChange={e => onChange({ enabled: e.target.checked })}/>
      <textarea aria-label={`${label}内容`} rows={3} value={option.text} maxLength={500} onChange={e => onChange({ text: e.target.value })}/>
      <input aria-label={`${label}权重`} type="number" min="0" max="1000000" step="any" value={option.weight} onChange={e => onChange({ weight: Number(e.target.value) })}/>
      <button aria-label={`删除${label}`} onClick={onRemove}>×</button>
    </div>
    <details className="option-details">
      <summary>{allowPenalty ? '次数、限制与惩罚条件' : '次数、时长与额外限制'}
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
      {allowPenalty && <label className="restrictions-input">惩罚触发条件
        <textarea rows={2} maxLength={penaltyTriggerLimit} value={penaltyTrigger ?? ''} onChange={e => onChange({ penaltyTrigger: e.target.value })} placeholder="例如：被动方抢答或用了禁词。"/>
      </label>}
    </details>
  </div>;
}
