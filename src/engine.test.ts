import { describe, it, expect } from 'vitest';
import { availablePenaltyPools, defaultBoard, defaults, draw, makeBoard, move, planMove, startupConfig, validateConfig, boardEntries, boardPoolRules, syncBoard, weightedPick, validIcon, withRecommendedPools, type Cell } from './engine';
import { legacyAdultPools } from './legacyPresetPools';
import { penaltyPoolId, suggestedPools } from './presetPools';
import defaultPreset from './presets/default.json';
import { version5Presets, version6Presets } from './previousPresets';
describe('weighted draw', () => {
 it('excludes up to three recent results and retains an eligible option', () => { const p=defaults().pools[0]; expect(draw(p,p.options.slice(0,3).map(o=>o.id),()=>0)?.id).toBe(p.options[3].id); p.options=p.options.slice(0,2); expect(draw(p,[p.options[0].id],()=>0)?.id).toBe(p.options[1].id); });
 it('weights eligible options and skips disabled or zero-weight entries', () => { const p=defaults().pools[0]; p.options=p.options.slice(0,4);p.options[0].weight=1;p.options[1].weight=3;p.options[2].enabled=false;p.options[3].weight=0;expect(draw(p,[],()=>0.24)?.id).toBe(p.options[0].id);expect(draw(p,[],()=>0.25)?.id).toBe(p.options[1].id); });
 it('returns null when no options can be drawn', () => {const p=defaults().pools[0];p.options.forEach(o=>o.enabled=false);expect(draw(p,[])).toBeNull();});
 it('retains default identities across reloads and ignores disabled entries in the recent window', () => {const p=defaults().pools[0];expect(defaults().pools[0].id).toBe(p.id);p.options[0].enabled=false;expect(draw(p,[p.options[0].id,p.options[1].id,p.options[2].id],()=>0)?.id).toBe(p.options[3].id);});
});
describe('configuration and board',()=>{it('round-trips exported JSON and rejects malformed or duplicate ids',()=>{const c=defaults();expect(validateConfig(JSON.parse(JSON.stringify(c)))).toEqual(c);c.pools[0].options[1].id=c.pools[0].options[0].id;expect(()=>validateConfig(c)).toThrow();});it('generates interior cells and clamps movement',()=>{expect(makeBoard(20,defaults(),()=>0)).toHaveLength(18);expect(move(18,6,20)).toBe(19);expect(move(1,-6,20)).toBe(0);});});

describe('animated turn planning', () => {
 const board = (position = 0, length = 20) => ({ position, length, cells: Array.from({length:length-2},():Cell=>({type:'pool',poolId:'default-a'})) });
 it('lists every traversed square and stops at the finish', () => {
   const plan = planMove(board(17), 6);
   expect(plan.dicePath).toEqual([18, 19]);
   expect(plan.cell).toBe('finish');
   expect(plan.position).toBe(19);
   expect(plan.bonus).toBeNull();
 });
 it('animates the forward leg but does not chain another movement square', () => {
   const b = board(); b.cells[1]={type:'forward',steps:3}; b.cells[4]={type:'backward',steps:2};
   const plan = planMove(b, 2);
   expect(plan.dicePath).toEqual([1, 2]);
   expect(plan.bonus).toEqual({type:'forward',amount:3,path:[3,4,5]});
   expect(plan.position).toBe(5);
   expect(plan.cell).toEqual({type:'backward',steps:2});
 });
 it('clamps a backward leg at the start, without visiting negative squares', () => {
   const b = board(); b.cells[0]={type:'backward',steps:3};
   const plan=planMove(b,1);
   expect(plan.bonus?.path).toEqual([0]);
   expect(plan.cell).toBe('start');
 });
 it('uses the displayed movement amount and resolves the final non-movement cell', () => {
   const b=board(1,50);b.cells[1]={type:'forward',steps:2};b.cells[3]={type:'chance'};
   const plan=planMove(b,1);
   expect(plan.bonus?.amount).toBe(2);
   expect(plan.position).toBe(4);
   expect(plan.cell).toEqual({type:'chance'});
 });
});


describe('custom board settings',()=>{
 it('migrates v1 without changing card and option identities',()=>{
  const old={version:1,pools:defaults().pools.slice(0,2).map(pool=>({...pool,options:pool.options.map(({id,text,weight,enabled})=>({id,text,weight,enabled}))}))};
  const updated=validateConfig(old);
  expect(updated.version).toBe(10);expect(updated.pools).toEqual(old.pools);
  expect(updated.penaltyPools).toEqual([]);
  expect(updated.board.pools.map(p=>p.enabled)).toEqual([true,true]);
 });
 it('supports an additional pool and uses its selected icon and weight',()=>{
  const c=defaults();const third={id:'third',name:'第三池',options:[{id:'third-option',text:'新活动',weight:1,enabled:true}]};
  c.pools.push(third);c.board=syncBoard(c.board,c.pools);
  c.board.pools.forEach(r=>{r.enabled=r.poolId==='third';r.icon='♡';r.weight=7;});
  Object.values(c.board.specials).forEach(r=>r.enabled=false);
  expect(boardEntries(c)).toEqual([{type:'pool',poolId:'third',weight:7}]);
  expect(makeBoard(20,c,()=>.5).every(cell=>cell.type==='pool'&&cell.poolId==='third')).toBe(true);
  expect(validateConfig(JSON.parse(JSON.stringify(c))).board.pools.at(-1)?.icon).toBe('♡');
 });
 it('uses relative pool weights for chance selections and excludes disabled or empty pools',()=>{
  const c=defaults();c.board.pools[0].weight=1;c.board.pools[1].weight=3;c.board.pools.slice(2).forEach(rule=>rule.enabled=false);
  expect(weightedPick(boardPoolRules(c),()=>.249)?.poolId).toBe(c.pools[0].id);
  expect(weightedPick(boardPoolRules(c),()=>.25)?.poolId).toBe(c.pools[1].id);
  c.pools[0].options.forEach(o=>o.enabled=false);c.board.pools[1].enabled=false;
  expect(boardPoolRules(c)).toEqual([]);expect(boardEntries(c).some(e=>e.type==='chance')).toBe(false);
 });
 it('assigns movement steps at generation time and repeats the same move on repeat visits',()=>{
  const c=defaults();c.board.pools.forEach(r=>r.enabled=false);Object.values(c.board.specials).forEach(r=>r.enabled=false);c.board.specials.forward.enabled=true;
  const cells=makeBoard(50,c,()=>.99);
  expect(cells.every(cell=>cell.type==='forward'&&cell.steps===6)).toBe(true);
  const b={length:50,position:0,cells};expect(planMove(b,1).bonus?.amount).toBe(6);expect(planMove(b,1)).toEqual(planMove(b,1));
 });
 it('rejects missing pool references and unusable all-zero board generation',()=>{
  const c=defaults();c.board.pools[0].poolId='missing';expect(()=>validateConfig(c)).toThrow();
  const empty=defaults();empty.board.pools.forEach(r=>r.weight=0);Object.values(empty.board.specials).forEach(r=>r.weight=0);
  expect(()=>makeBoard(20,empty)).toThrow(/没有可用/);
 });
 it('round-trips embedded images and rejects oversized icons or unsafe image types',()=>{
  const c=defaults();const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jI9sAAAAASUVORK5CYII=';
  c.board.icons.player=png;
  expect(validateConfig(JSON.parse(JSON.stringify(c))).board.icons.player).toBe(png);
  expect(validIcon('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
  expect(validIcon('data:image/png;base64,'+'A'.repeat(150000))).toBe(false);
 });
});


describe('bundled icon configuration',()=>{
 it('preserves named vector icons in JSON and rejects unknown library entries',()=>{
  const c=defaults();c.board.pools[0].icon='ph:handheart';c.board.icons.player='ph:cat';
  const imported=validateConfig(JSON.parse(JSON.stringify(c)));
  expect(imported.board.pools[0].icon).toBe('ph:handheart');expect(imported.board.icons.player).toBe('ph:cat');
  expect(validIcon('ph:not-real')).toBe(false);
 });
});


describe('board display preferences',()=>{
 it('hides tile names by default and migrates older v2 configuration without losing icons',()=>{
  const old=JSON.parse(JSON.stringify(defaults()));old.version=2;delete old.board.showLabels;old.board.pools[0].icon='♡';
  const c=validateConfig(old);expect(c.board.showLabels).toBe(false);expect(c.board.pools[0].icon).toBe('♡');
  expect(defaults().board.showLabels).toBe(false);
 });
 it('round-trips the tile name switch and rejects non-boolean settings',()=>{
  const c=defaults();c.board.showLabels=true;expect(validateConfig(JSON.parse(JSON.stringify(c))).board.showLabels).toBe(true);
  const invalid=JSON.parse(JSON.stringify(c));invalid.board.showLabels='yes';expect(()=>validateConfig(invalid)).toThrow(/文字显示/);
 });
 it('uses bundled Phosphor icons throughout a new default board',()=>{
  const b=defaults().board;expect([...b.pools.map(r=>r.icon),...Object.values(b.specials).map(r=>r.icon),...Object.values(b.icons)].every(icon=>icon.startsWith('ph:')&&validIcon(icon))).toBe(true);
 });
});


describe('board migration',()=>{
 it('removes retired rules and the map decoration while preserving custom pool settings',()=>{
  const old=JSON.parse(JSON.stringify(defaults()));old.version=2;old.board.specials.coin={icon:'ph:coins',weight:9,enabled:true};old.board.icons.map='ph:compass';old.board.pools[0].weight=7;
  const c=validateConfig(old);expect(c.version).toBe(10);expect(c.board.pools[0].weight).toBe(7);expect(c.pools).toEqual(old.pools);
  expect(Object.keys(c.board.specials)).toEqual(['chance','forward','backward']);expect(Object.keys(c.board.icons)).toEqual(['start','finish','player']);
  expect(makeBoard(50,c).every(cell=>['pool','chance','forward','backward'].includes(cell.type))).toBe(true);
 });
});

describe('role names and expanded presets', () => {
 it('round-trips names and validates malformed imports', () => {
  const config = defaults();
  config.roles = { active: '  队长 ', passive: '小狐狸' };
  expect(validateConfig(JSON.parse(JSON.stringify(config))).roles).toEqual({ active: '队长', passive: '小狐狸' });
  expect(() => validateConfig({ ...config, roles: { active: '名字\n第二行', passive: '' } })).toThrow(/双方称呼/);
 });

 it('replaces untouched v4 pools and remaps renamed board rules', () => {
  const pools = [...structuredClone(legacyAdultPools), version5Presets().find(p => p.id === 'preset-couple')!];
  const board = defaultBoard(pools);
  board.pools[0] = { ...board.pools[0], weight: 9, enabled: false, icon: '♡' };
  const upgraded = validateConfig({ version: 4, pools, board });
  expect(upgraded.roles).toEqual({ active: '', passive: '' });
  expect(upgraded.pools.map(pool => pool.options.length)).toEqual([25, 25, 25, 20]);
  expect(upgraded.board.pools.find(rule => rule.poolId === 'preset-training')).toEqual({ ...board.pools[0], poolId: 'preset-training' });
  expect(upgraded.board.pools.some(rule => rule.poolId === 'preset-teasing')).toBe(false);
  expect(validateConfig(upgraded)).toEqual(upgraded);
 });

 it('moves edited v4 cards into their matching new classification', () => {
  const pools = structuredClone(legacyAdultPools);
  pools[0].options[0].text = '自己编辑的内容';
  pools[0].options[0].enabled = false;
  pools[1].options.pop();
  const upgraded = validateConfig({ version: 4, pools, board: defaultBoard(pools) });
  expect(upgraded.pools.find(pool => pool.id === 'preset-training')?.options.at(-1)).toEqual(pools[0].options[0]);
  expect(upgraded.pools.some(pool => pool.id === pools[1].id)).toBe(false);
 });
});

describe('challenge consequences', () => {
 it('loads and exports the bundled preset with three challenge pools and three penalty tiers', () => {
  const config = defaults();
  expect(config).toEqual(defaultPreset);
  expect(config.pools.map(pool => [pool.name, pool.options.length])).toEqual([
   ['感官刺激', 25], ['角色扮演', 25], ['情感升温', 25], ['惩罚（轻度）', 15], ['惩罚（中度）', 18], ['惩罚（重度）', 20],
  ]);
  const challenges = config.pools.slice(0, 3);
  const penalties = config.pools.slice(3);
  expect(challenges.every(pool => pool.options.every(option => option.penaltyTrigger?.trim()))).toBe(true);
  expect(availablePenaltyPools(config, config.pools[0].id)).toEqual(penalties.map(pool => ({ pool, weight: 1 })));
  expect(boardPoolRules(config).map(rule => rule.poolId)).toEqual(challenges.map(pool => pool.id));
  expect(penalties.every(pool => !availablePenaltyPools(config, pool.id).length)).toBe(true);
  penalties.forEach(pool => pool.options.forEach(option => { option.enabled = false; }));
  expect(availablePenaltyPools(config, config.pools[0].id)).toEqual([]);
  expect(defaults()).toEqual(defaultPreset);
 });

 it('adds missing bundled penalty tiers alongside existing settings and pool weights', () => {
  const config = defaults();
  expect(withRecommendedPools(config)).toBe(config);
  config.pools = config.pools.slice(0, 4);
  config.board = syncBoard(config.board, config.pools);
  config.penaltyPools = [{ ...config.penaltyPools[0], weight: 0 }];
  const expanded = withRecommendedPools(config);
  expect(expanded.pools).toEqual(defaults().pools);
  expect(expanded.penaltyPools).toEqual([...config.penaltyPools, ...defaults().penaltyPools.slice(1)]);
  expect(expanded.board).toEqual(defaults().board);
  expect(validateConfig(expanded)).toEqual(expanded);
 });

 it('selects between configured penalty pools by weight and skips zero-weight or empty pools', () => {
  const config = defaults();
  const [challenge, extraPenalty, emptyPenalty, originalPenalty] = config.pools;
  emptyPenalty.options.forEach(option => { option.weight = 0; });
  config.penaltyPools = [
   { poolId: originalPenalty.id, weight: 3 }, { poolId: extraPenalty.id, weight: 1 }, { poolId: emptyPenalty.id, weight: 9 },
  ];
  const available = availablePenaltyPools(config, challenge.id);
  expect(available).toEqual([{ pool: originalPenalty, weight: 3 }, { pool: extraPenalty, weight: 1 }]);
  expect(weightedPick(available, () => 0.749)?.pool.id).toBe(originalPenalty.id);
  expect(weightedPick(available, () => 0.75)?.pool.id).toBe(extraPenalty.id);
  config.penaltyPools[1].weight = 0;
  expect(availablePenaltyPools(config, challenge.id)).toEqual([{ pool: originalPenalty, weight: 3 }]);
  expect(availablePenaltyPools(config, extraPenalty.id)).toEqual([]);
  config.penaltyPools[0].weight = 0;
  expect(availablePenaltyPools(config, challenge.id)).toEqual([]);
 });

 it('validates persisted penalty pool rules and preserves the original pool for older configurations', () => {
  const config = defaults();
  const rule = { poolId: config.pools[1].id, weight: 2.5 };
  config.penaltyPools.push(rule);
  expect(validateConfig(JSON.parse(JSON.stringify(config))).penaltyPools).toEqual(config.penaltyPools);
  expect(() => validateConfig({ ...config, penaltyPools: [rule, rule] })).toThrow(/惩罚池/);
  expect(() => validateConfig({ ...config, penaltyPools: [{ ...rule, poolId: 'missing' }] })).toThrow(/惩罚池/);
  for (const weight of [-1, '2', Infinity, 1_000_001]) {
   expect(() => validateConfig({ ...config, penaltyPools: [{ ...rule, weight }] })).toThrow(/惩罚池权重/);
  }
  expect(validateConfig({ ...config, penaltyPools: [] }).penaltyPools).toEqual([]);
  const pools = suggestedPools();
  expect(validateConfig({ version: 8, pools, board: defaultBoard(pools) }).penaltyPools).toEqual([{ poolId: penaltyPoolId, weight: 1 }]);
 });

 it('reclassifies v6 defaults, removes bundled penalties and preserves custom cards and choices', () => {
  const pools = version6Presets();
  const roleplay = pools.find(pool => pool.id === 'preset-training')!;
  const original = { ...roleplay.options[0], weight: 7, enabled: false };
  roleplay.options[0] = original;
  const teasing = pools.find(pool => pool.id === 'preset-teasing')!;
  const custom = { ...teasing.options[0], text: '自写挑战规则' };
  teasing.options[0] = custom;
  const penalty = pools.find(pool => pool.id === penaltyPoolId)!;
  penalty.options.at(-1)!.enabled = true;
  const customPenalty = { id: 'user-penalty', text: '自写惩罚', enabled: true, weight: 1 };
  penalty.options.push(customPenalty);
  const upgraded = validateConfig({ version: 6, pools, board: defaultBoard(pools) });
  expect(upgraded.pools.map(pool => pool.name)).toEqual(['感官刺激', '角色扮演', '情感升温', '惩罚']);
  expect(upgraded.pools[1].options.slice(-2)).toEqual([original, custom]);
  expect(upgraded.pools[3].options).toContainEqual(customPenalty);
  expect(upgraded.speech.autoRead).toBe(false);
  expect(validateConfig(upgraded)).toEqual(upgraded);
 });

 it('replaces the v6 penalty pool with the compatibility catalog', () => {
  const pools = version6Presets();
  const upgraded = validateConfig({ version: 6, pools, board: defaultBoard(pools) });
  expect(upgraded.pools[3].options).toEqual(suggestedPools()[3].options);
  expect(availablePenaltyPools(upgraded, upgraded.pools[0].id)).toEqual([{ pool: upgraded.pools[3], weight: 1 }]);
 });

 it('upgrades an empty v7 penalty pool once and preserves later edits', () => {
  const pools = suggestedPools();
  const board = defaultBoard(pools);
  const originalOptions = pools[3].options;
  pools[3].options = [];
  const migrated = validateConfig({ version: 7, pools, board });
  expect(migrated.pools[3].options).toEqual(originalOptions);
  migrated.pools[3].options = [];
  expect(validateConfig(migrated).pools[3].options).toEqual([]);
  pools[3].options = [{ id: 'own', text: '自己设定', weight: 1, enabled: true }];
  expect(validateConfig({ version: 7, pools, board }).pools[3].options).toEqual(pools[3].options);
 });

 it('round-trips custom triggers and validates larger values', () => {
  const config = defaults();
  config.pools[0].options[0].penaltyTrigger = '  被动方说出禁词。 ';
  expect(validateConfig(config).pools[0].options[0].penaltyTrigger).toBe('被动方说出禁词。');
  config.pools[0].options[0].penaltyTrigger = '违'.repeat(201);
  expect(() => validateConfig(config)).toThrow(/惩罚触发条件/);
 });
});

describe('automatic preset loading', () => {
 it('loads the new preset for first visits and untouched earlier defaults', () => {
  expect(startupConfig(null)).toEqual(defaults());
  expect(startupConfig('broken config')).toEqual(defaults());
  const pools = suggestedPools();
  const board = defaultBoard(pools);
  board.pools.forEach(rule => { rule.enabled = rule.poolId !== penaltyPoolId; });
  expect(startupConfig(JSON.stringify({ version: 8, pools, board }))).toEqual(defaults());

  const old = defaults();
  old.pools.forEach(pool => pool.options.forEach(card => {
    delete card.materialDraw;
    if (card.id === 'penalty-medium-10' || card.id === 'penalty-heavy-09') {
      card.materials = card.materials?.filter(path => path !== 'roleplay.animal_commands.cat');
    }
  }));
  expect(startupConfig(JSON.stringify(old))).toEqual(defaults());
  old.board.pools.forEach(rule => { if (old.penaltyPools.some(item => item.poolId === rule.poolId)) rule.weight = 3; });
  old.pools.forEach(pool => pool.options.forEach(card => { delete card.materials; }));
  expect(startupConfig(JSON.stringify({ ...old, version: 9 }))).toEqual(defaults());
  expect(startupConfig(JSON.stringify(old))).toEqual(old);

  old.roles.active = '队长';
  expect(startupConfig(JSON.stringify({ ...old, version: 9 }))).toEqual(old);

  old.roles.active = '';
  old.pools[1].options.find(card => card.id === 'preset-training-v7-4')!.materials = ['service_tasks.light', 'titles.light'];
  old.pools[1].options.find(card => card.id === 'preset-training-v7-22')!.materials = ['titles.light'];
  old.pools[4].options.find(card => card.id === 'penalty-medium-14')!.materials = ['copy_lines.medium'];
  expect(startupConfig(JSON.stringify(old))).toEqual(defaults());
  old.pools[1].options[0].weight = 2;
  expect(startupConfig(JSON.stringify(old))).toEqual(old);
 });
});

describe('retired starter pools', () => {
 const starter = (id: string, name: string, cards: string[]) => ({
  id, name, options: cards.map((text, index) => ({ id: `${id}-${index + 1}`, text, weight: 1, enabled: true })),
 });
 const starterA = () => starter('default-a', '选项 A', ['一起听一首歌', '分享一个小故事', '进行一次深呼吸', '选择一项轻松活动']);
 const starterB = () => starter('generated-id', '选项 B', ['休息片刻', '喝一杯水', '互相说一句鼓励的话', '自由选择一项活动']);

 it('replaces both early starter pools with the legacy recommendations', () => {
  const config = validateConfig({ version: 1, pools: [starterA(), starterB()] });
  expect(config.pools).toEqual(suggestedPools());
  expect(config.penaltyPools).toEqual([{ poolId: penaltyPoolId, weight: 1 }]);
 });

 it('retires untouched placeholders in saved configs while preserving edits, settings and IDs', () => {
  const config = defaults();
  const existing = config.pools[0];
  existing.options[0].enabled = false;
  const edited = starterA();
  edited.options[0].weight = 9;
  const custom = starter('custom', '自定义', ['自写卡片']);
  custom.options[0].id = 'preset-training-v7-1';
  config.pools = [starterB(), edited, custom, existing];
  config.board = syncBoard(config.board, config.pools);
  config.board.pools.find(rule => rule.poolId === existing.id)!.weight = 8;
  config.board.showLabels = true;
  config.roles.active = '队长';

  const migrated = validateConfig({ ...config, version: 6 });
  expect(migrated.pools.slice(0, 3)).toEqual([edited, custom, existing]);
  expect(migrated.pools.slice(3).map(pool => pool.id)).toEqual(suggestedPools().slice(1).map(pool => pool.id));
  expect(migrated.board.pools.find(rule => rule.poolId === existing.id)?.weight).toBe(8);
  expect(migrated.board.pools.some(rule => rule.poolId === 'generated-id')).toBe(false);
  expect(migrated.board.showLabels).toBe(true);
  expect(migrated.roles.active).toBe('队长');
  expect(validateConfig(migrated)).toEqual(migrated);
 });
});
