import type { Option, Pool } from './engine';
import { renderRoleNames, type RoleNames } from './roles';

export type StageKind = 'content' | 'measure' | 'restriction';
export type DrawStage = { kind: StageKind; label: string; value: string; candidates: string[] };

export function spokenDraw(stages: DrawStage[], penaltyTrigger?: string): string {
  return [
    ...stages.map(stage => stage.kind === 'content' ? stage.value : `${stage.label}，${stage.value}`),
    ...(penaltyTrigger ? [`惩罚触发条件，${penaltyTrigger}`] : []),
  ].map(part => /[。！？.!?]$/.test(part) ? part : `${part}。`).join('\n');
}

export function drawStages(pool: Pool, option: Option, names: RoleNames, random = Math.random): DrawStage[] {
  const stages: DrawStage[] = [{
    kind: 'content', label: '内容', value: renderRoleNames(option.text, names),
    candidates: pool.options.filter(candidate => candidate.enabled && candidate.weight > 0 && candidate.text.trim())
      .map(candidate => renderRoleNames(candidate.text, names)),
  }];
  const measure = option.measure;
  if (measure) {
    const length = measure.max - measure.min + 1;
    const format = (n: number) => `${n} ${measure.unit}`;
    stages.push({
      kind: 'measure',
      label: measure.unit === '次' ? '次数' : '时长',
      value: format(measure.min + Math.floor(random() * length)),
      candidates: Array.from({ length: Math.min(12, length) }, (_, i) => format(measure.min + Math.floor(i * (length - 1) / Math.max(1, Math.min(12, length) - 1)))),
    });
  }
  if (option.restrictions?.length) {
    const candidates = option.restrictions.map(line => renderRoleNames(line, names));
    stages.push({ kind: 'restriction', label: '额外限制', value: candidates[Math.floor(random() * candidates.length)], candidates });
  }
  return stages;
}
