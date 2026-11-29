import library from './presets/materials.json';

export type MaterialDrawSettings = { mode: 'each' | 'one'; counts?: Record<string, number> };

export function materialDrawCount(settings: MaterialDrawSettings | undefined, path: string): number {
  const counts = settings?.counts;
  return counts && Object.hasOwn(counts, path) ? counts[path] : 1;
}

export function isMaterialPath(value: unknown): value is string {
  return typeof value === 'string' && value.split('.').every(segment => Boolean(segment) && segment.trim() === segment && !/[\u0000-\u001f]/u.test(segment));
}

export function parseMaterialPools(value: unknown): ReadonlyMap<string, readonly string[]> {
  const pools = new Map<string, string[]>();
  function visit(group: unknown, parent: string) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) {
      throw new Error(`素材库的「${parent || '根目录'}」须为分类对象。`);
    }
    for (const [key, child] of Object.entries(group)) {
      if (key.includes('.') || !isMaterialPath(key)) throw new Error(`素材类别名称无效：${key}`);
      const path = parent ? `${parent}.${key}` : key;
      if (!Array.isArray(child)) {
        visit(child, path);
        continue;
      }
      const entries = child.map(line => {
        if (typeof line !== 'string' || !line.trim()) throw new Error(`素材池「${path}」只能包含非空字符串。`);
        return line.trim();
      });
      if (entries.length) pools.set(path, [...new Set(entries)]);
    }
  }
  visit(value, '');
  return pools;
}

export const materialPools = parseMaterialPools(library);

const segmentLabels = new Map(Object.entries({
  titles: '称呼', humiliation_phrases: '调侃台词', copy_lines: '抄写句子', reflection_templates: '反思模板',
  service_tasks: '侍者任务', simple_commands: '简短口令', roleplay: '角色扮演', third_person_templates: '第三人称台词',
  body_writing: '书写短语', praise_aftercare: '夸奖与安抚', pose_display: '姿势展示',
  animal_commands: '动物口令', interrogation_questions: '问答', brat_tamer: '挑衅与回应', ms_scenes: '主仆场景',
  defiance_examples: '挑衅示例', tame_responses: '回应示例', dog: '狗', cat: '猫', generic: '通用',
  light: '轻度', medium: '中度', heavy: '重度',
}));

export const materialPathLabel = (path: string) => path.split('.').map(key => segmentLabels.get(key) ?? key).join(' · ');
