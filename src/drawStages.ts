import type { Option, Pool } from './engine';
import { materialDrawCount, materialPathLabel, materialPools } from './materials';
import { renderRoleNames, type RoleNames } from './roles';

export type StageKind = 'content' | 'measure' | 'restriction' | 'material';
export type DrawStage = { id: string; kind: StageKind; label: string; value: string; candidates: string[]; durationSeconds?: number };

export function spokenDraw(stages: DrawStage[], penaltyTrigger?: string): string {
  return [
    ...stages.map(stage => stage.kind === 'content' ? stage.value : `${stage.label}，${stage.value}`),
    ...(penaltyTrigger ? [`惩罚触发条件，${penaltyTrigger}`] : []),
  ].map(part => /[。！？.!?]$/.test(part) ? part : `${part}。`).join('\n');
}

export function drawStages(pool: Pool, option: Option, names: RoleNames, random = Math.random): DrawStage[] {
  const stages: DrawStage[] = [{
    id: 'content', kind: 'content', label: '内容', value: renderRoleNames(option.text, names),
    candidates: pool.options.filter(candidate => candidate.enabled && candidate.weight > 0 && candidate.text.trim())
      .map(candidate => renderRoleNames(candidate.text, names)),
  }];
  const measure = option.measure;
  if (measure) {
    const length = measure.max - measure.min + 1;
    const format = (n: number) => `${n} ${measure.unit}`;
    const amount = measure.min + Math.floor(random() * length);
    stages.push({
      id: 'measure', kind: 'measure',
      label: measure.unit === '次' ? '次数' : '时长',
      value: format(amount),
      candidates: Array.from({ length: Math.min(12, length) }, (_, i) => format(measure.min + Math.floor(i * (length - 1) / Math.max(1, Math.min(12, length) - 1)))),
      durationSeconds: measure.unit === '次' ? undefined : amount * (measure.unit === '分钟' ? 60 : 1),
    });
  }
  const drawText = (id: string, kind: 'restriction' | 'material', label: string, entries: readonly string[], count = 1) => {
    const lines = entries.map(line => renderRoleNames(line, names));
    const candidates = kind === 'material' ? [...new Set(lines)] : lines;
    const available = [...candidates];
    const selected: string[] = [];
    while (available.length && selected.length < count) {
      selected.push(...available.splice(Math.floor(random() * available.length), 1));
    }
    const value = selected.length > 1 ? selected.map((line, index) => `${index + 1}. ${line}`).join('\n') : selected[0];
    stages.push({ id, kind, label, value, candidates });
  };
  if (option.restrictions?.length) drawText('restriction', 'restriction', '额外限制', option.restrictions);
  const availablePaths = (option.materials ?? []).filter(path => materialPools.has(path));
  const paths = option.materialDraw?.mode === 'one' && availablePaths.length > 1
    ? [availablePaths[Math.floor(random() * availablePaths.length)]] : availablePaths;
  for (const path of paths) {
    drawText(`material:${path}`, 'material', `素材 · ${materialPathLabel(path)}`, materialPools.get(path)!, materialDrawCount(option.materialDraw, path));
  }
  return stages;
}
