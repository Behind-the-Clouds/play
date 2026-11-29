import { describe, expect, it } from 'vitest';
import { defaults, validateConfig } from './engine';
import { drawStages, spokenDraw } from './drawStages';
import { materialPools, parseMaterialPools } from './materials';

describe('card-specific draw stages', () => {
  it('uses inclusive integer endpoints and restrictions from the selected card', () => {
    const pool = defaults().pools[0];
    const option = pool.options[0];
    const names = defaults().roles;
    expect(drawStages(pool, option, names, () => 0).map(s => [s.label, s.value])).toEqual([
      ['内容', option.text], ['次数', '2 次'], ['额外限制', option.restrictions![0]],
    ]);
    const high = drawStages(pool, option, names, () => .999999);
    expect(high[1].value).toBe('5 次');
    expect(high[2].value).toBe(option.restrictions![1]);
  });

  it('skips missing stages and supports a fixed value or restrictions alone', () => {
    const { pools, roles } = defaults();
    const pool = pools.find(p => p.id === 'preset-couple')!, option = pool.options[0];
    expect(drawStages(pool, option, roles).map(s => s.kind)).toEqual(['content']);
    expect(drawStages(pool, { ...option, restrictions: ['无额外限制'] }, roles).map(s => s.kind)).toEqual(['content', 'restriction']);
    expect(drawStages(pool, { ...option, measure: { unit: '秒', min: 20, max: 20 } }, roles)[1].value).toBe('20 秒');
  });

  it('keeps the exact drawn time for countdowns and leaves repetitions untimed', () => {
    const { pools, roles } = defaults();
    const pool = pools[0];
    const measure = { min: 2, max: 4 };
    const stage = (unit: '次' | '秒' | '分钟') => drawStages(pool, { ...pool.options[0], measure: { ...measure, unit } }, roles, () => 0.5)[1];
    expect(stage('秒')).toMatchObject({ value: '3 秒', durationSeconds: 3 });
    expect(stage('分钟')).toMatchObject({ value: '3 分钟', durationSeconds: 180 });
    expect(stage('次').durationSeconds).toBeUndefined();
  });

  it('renders both roles once in the reel, reveal and restrictions without modifying the original card', () => {
    const pool = defaults().pools[0];
    const option = { ...pool.options[0], text: '主动方叫被动方过来。', restrictions: ['被动方轻声念主动方的称呼'] };
    pool.options = [option];
    const names = { active: '被动方一号', passive: '小狐狸' };
    const [content, measure, restriction] = drawStages(pool, option, names, () => 0);
    expect(content.value).toBe('被动方一号叫小狐狸过来。');
    expect(content.candidates).toEqual([content.value]);
    expect(measure.value).toBe('2 次');
    expect(restriction.value).toBe('小狐狸轻声念被动方一号的称呼');
    expect(restriction.candidates).toEqual([restriction.value]);
    expect(option.text).toBe('主动方叫被动方过来。');
    expect(drawStages(pool, option, { ...names, passive: '' })[0].value).toBe('被动方一号叫被动方过来。');
  });

  it('validates ranges and keeps custom settings in JSON', () => {
    const config = defaults();
    config.theme.mode = 'custom';
    config.theme.custom.accent = '#88EECC';
    config.theme.hearts = false;
    config.pools[0].options[0].restrictions = ['轻声回应', '', ' 轻声回应 '];
    const saved = validateConfig(JSON.parse(JSON.stringify(config)));
    expect(saved.theme).toEqual(config.theme);
    expect(saved.pools[0].options[0].restrictions).toEqual(['轻声回应']);
    config.pools[0].options[0].measure = { unit: '次', min: 9, max: 3 };
    expect(() => validateConfig(config)).toThrow(/范围无效/);
  });

  it('draws one entry per selected material pool after the other stages and reads the results', () => {
    const pool = defaults().pools[0];
    const option = { ...pool.options[0], materials: ['service_tasks.light', 'missing.category', 'titles.light'] };
    const stages = drawStages(pool, option, { active: '队长', passive: '' }, () => 0);
    expect(stages.map(stage => stage.id)).toEqual(['content', 'measure', 'restriction', 'material:service_tasks.light', 'material:titles.light']);
    expect(stages.slice(-2).map(stage => stage.value)).toEqual([
      materialPools.get('service_tasks.light')![0].replace('主动方', '队长'), materialPools.get('titles.light')![0],
    ]);
    expect(spokenDraw(stages)).toContain('素材 · 侍者任务 · 轻度，');
  });

  it('reads mixed-depth JSON and preserves or rejects card paths appropriately on import', () => {
    const pools = parseMaterialPools({ straight: ['Example'], custom: { branch: { level: ['A', 'A', 'B'] }, empty: [] } });
    expect([...pools]).toEqual([['straight', ['Example']], ['custom.branch.level', ['A', 'B']]]);
    expect(() => parseMaterialPools({ invalid: ['OK', 123] })).toThrow(/字符串/);
    const config = defaults();
    const presetPaths = config.pools.flatMap(pool => pool.options.flatMap(option => option.materials ?? []));
    expect(presetPaths.length).toBeGreaterThan(1);
    expect(presetPaths.every(path => materialPools.has(path))).toBe(true);
    const card = config.pools[0].options[0];
    card.materials = ['straight', 'custom.branch.level', 'straight'];
    expect(validateConfig(JSON.parse(JSON.stringify(config))).pools[0].options[0].materials).toEqual(['straight', 'custom.branch.level']);
    card.materials = ['custom..level'];
    expect(() => validateConfig(config)).toThrow(/素材类别/);
  });

  it('honors preset material counts and chooses exactly one category for alternatives', () => {
    const config = defaults();
    const materialsFor = (id: string, random: number) => {
      const pool = config.pools.find(item => item.options.some(card => card.id === id))!;
      const card = pool.options.find(item => item.id === id)!;
      return drawStages(pool, card, config.roles, () => random).filter(stage => stage.kind === 'material');
    };
    const lines = materialsFor('penalty-light-08', 0)[0].value.split('\n').map(line => line.replace(/^\d+\. /, ''));
    expect(lines).toHaveLength(3);
    expect(new Set(lines).size).toBe(3);
    for (const id of ['penalty-medium-10', 'penalty-heavy-09']) {
      expect(materialsFor(id, 0).map(stage => stage.id)).toEqual(['material:roleplay.animal_commands.dog']);
      expect(materialsFor(id, 0.5).map(stage => stage.id)).toEqual(['material:roleplay.animal_commands.cat']);
      expect(materialsFor(id, 0.99999).map(stage => stage.id)).toEqual(['material:roleplay.animal_commands.generic']);
    }
    expect(materialsFor('penalty-heavy-15', 0).map(stage => stage.id)).toEqual(['material:copy_lines.heavy']);
    expect(materialsFor('penalty-heavy-15', 0.99999).map(stage => stage.id)).toEqual(['material:reflection_templates.heavy']);
  });

  it('rejects material draw counts that are invalid or refer to unselected pools', () => {
    const config = defaults();
    const card = config.pools[0].options[0];
    card.materials = ['titles.light'];
    card.materialDraw = { mode: 'each', counts: { 'titles.light': 0 } };
    expect(() => validateConfig(config)).toThrow(/抽取条数/);
    card.materialDraw = { mode: 'each', counts: { 'titles.heavy': 2 } };
    expect(() => validateConfig(config)).toThrow(/须勾选/);
  });
});
