import { describe, expect, it } from 'vitest';
import { defaults, validateConfig } from './engine';
import { drawStages } from './drawStages';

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
});
