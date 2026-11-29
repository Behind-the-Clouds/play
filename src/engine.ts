import { builtinIcon } from './iconData';
import { isLegacyStarterPool, legacyAdultPools } from './legacyPresetPools';
import { penaltyPoolId, presetIcons, suggestedPools } from './presetPools';
import defaultPreset from './presets/default.json';
import { version5Presets, version6Presets } from './previousPresets';
import { defaultAudioSettings, validateAudioSettings, validateSpeechSettings, type AudioSettings, type SpeechSettings } from './audioSettings';
import { validateRoleNames, type RoleNames } from './roles';
import { validateTheme, type Theme } from './themes';
import { isMaterialPath, type MaterialDrawSettings } from './materials';

export const measureUnits = ['次', '秒', '分钟'] as const;
export type Measure = { unit: typeof measureUnits[number]; min: number; max: number };
export const penaltyTriggerLimit = 200;
export type Option = { id: string; text: string; weight: number; enabled: boolean; measure?: Measure; restrictions?: string[]; materials?: string[]; materialDraw?: MaterialDrawSettings; penaltyTrigger?: string };
export type Pool = { id: string; name: string; options: Option[] };
export type PenaltyPoolRule = { poolId: string; weight: number };
export const specialTypes = ['chance', 'forward', 'backward'] as const;
export type SpecialType = typeof specialTypes[number];
export type TileRule = { icon: string; weight: number; enabled: boolean };
export type PoolRule = TileRule & { poolId: string };
export type BoardConfig = {
  showLabels: boolean;
  pools: PoolRule[];
  specials: Record<SpecialType, TileRule>;
  icons: { start: string; finish: string; player: string };
};
export type Config = { version: 10; pools: Pool[]; penaltyPools: PenaltyPoolRule[]; board: BoardConfig; theme: Theme; roles: RoleNames; audio: AudioSettings; speech: SpeechSettings };
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const cellLabels: Record<SpecialType, string> = { chance: '机会', forward: '前进', backward: '后退' };
export const hasOptions = (pool: Pool) => pool.options.some(o => o.enabled && o.weight > 0 && o.text.trim());
export const isPenaltyPool = ({ penaltyPools }: Config, id: string) => penaltyPools.some(rule => rule.poolId === id);
export function availablePenaltyPools(config: Config, drawnPoolId: string): { pool: Pool; weight: number }[] {
  if (isPenaltyPool(config, drawnPoolId)) return [];
  return config.penaltyPools.flatMap(({ poolId, weight }) => {
    const pool = config.pools.find(item => item.id === poolId);
    return weight > 0 && pool && hasOptions(pool) ? [{ pool, weight }] : [];
  });
}
export function defaultBoard(pools: Pool[]): BoardConfig {
  return {
    showLabels: false,
    pools: pools.map((p, i) => ({ poolId: p.id, icon: presetIcons[p.id] ?? (['ph:cards', 'ph:lotus'][i] ?? 'ph:gift'), enabled: i < 2 && p.id !== penaltyPoolId, weight: 3 })),
    specials: { chance: {icon:'ph:shuffle',weight:2,enabled:true}, forward: {icon:'ph:fast',weight:2,enabled:true}, backward: {icon:'ph:rewind',weight:2,enabled:true} },
    icons: { start:'ph:flag', finish:'ph:trophy', player:'ph:plane' },
  };
}
export function syncBoard(board: BoardConfig, pools: Pool[]): BoardConfig {
  return { ...board, pools: pools.map(p => board.pools.find(r => r.poolId === p.id) ?? {poolId:p.id,icon:presetIcons[p.id]??'ph:gift',weight:3,enabled:false}) };
}
export function defaults(): Config {
  return structuredClone(builtInConfig);
}

function upgradeDefaults(config: Config): Config {
  const oldEvents = { button: 'tap', shuffle: 'cards', reveal: 'bell', penalty: 'low', dice: 'roll', step: 'softstep' };
  const wasDefaultAudio = Object.entries(oldEvents).every(([event, choice]) => config.audio.events[event as keyof typeof oldEvents] === choice);
  const audio = wasDefaultAudio ? { ...config.audio, events: defaultAudioSettings().events } : config.audio;
  const ids = new Set(config.pools.flatMap(pool => [pool.id, ...pool.options.map(option => option.id)]));
  const recommended = suggestedPools().find(pool => pool.id === penaltyPoolId)!;
  const pools = config.pools.map(pool => pool.id === penaltyPoolId && pool.options.length === 0
    ? { ...pool, options: recommended.options.map(option => reserveOptionId(option, ids)) }
    : pool);
  return { ...config, pools, audio };
}

function reserveOptionId(option: Option, ids: Set<string>): Option {
  let id = option.id;
  for (let suffix = 2; ids.has(id); suffix++) id = `${option.id}-${suffix}`;
  ids.add(id);
  return { ...option, id };
}

export function withRecommendedPools(config: Config): Config {
  const ids = new Set(config.pools.flatMap(pool => [pool.id, ...pool.options.map(option => option.id)]));
  const missing = builtInConfig.pools.filter(pool => !ids.has(pool.id)).slice(0, 30 - config.pools.length);
  if (!missing.length) return config;
  const addedIds = new Set(missing.map(pool => pool.id));
  addedIds.forEach(id => ids.add(id));
  const additions = structuredClone(missing).map(pool => ({
    ...pool,
    options: pool.options.map(option => reserveOptionId(option, ids)),
  }));
  const board = {
    ...config.board,
    pools: [...config.board.pools, ...builtInConfig.board.pools.filter(rule => addedIds.has(rule.poolId)).map(rule => ({ ...rule, enabled: false }))],
  };
  const penaltyPools = builtInConfig.penaltyPools.filter(rule => addedIds.has(rule.poolId)).map(rule => ({ ...rule }));
  return { ...config, pools: [...config.pools, ...additions], board, penaltyPools: [...config.penaltyPools, ...penaltyPools] };
}

const previousPoolTargets = new Map([
  ['preset-sensory', 'preset-sensory-play'],
  ['preset-sensory-play', 'preset-sensory-play'],
  ['preset-command', 'preset-training'],
  ['preset-training', 'preset-training'],
  ['preset-teasing', 'preset-training'],
  ['preset-couple', 'preset-couple'],
  [penaltyPoolId, penaltyPoolId],
]);

function sameLegacyCard(option: Option, original: Option, poolId: string): boolean {
  const fields = ['text', 'measure', 'restrictions', 'materials', 'materialDraw', 'penaltyTrigger'] as const;
  return fields.every(key => JSON.stringify(option[key]) === JSON.stringify(original[key]))
    && (poolId === penaltyPoolId || (option.enabled === original.enabled && option.weight === original.weight));
}

function upgradeCatalog(config: Config): Config {
  const templates = suggestedPools();
  const previous = [...legacyAdultPools, ...version5Presets(), ...version6Presets()];
  const retiredPresets = config.pools.filter(pool => {
    if (!previousPoolTargets.has(pool.id)) return false;
    const current = templates.find(template => template.id === pool.id);
    return !current || pool.name !== current.name || previous.some(original => original.id === pool.id
      && original.options.some(card => pool.options.some(option => option.id === card.id && sameLegacyCard(option, card, pool.id))));
  });
  const retiredIds = new Set(retiredPresets.map(pool => pool.id));
  const retained = config.pools.filter(pool => !retiredIds.has(pool.id) && !isLegacyStarterPool(pool));
  if (retained.length === config.pools.length) return config;

  const edits = new Map<string, Option[]>();
  for (const pool of retiredPresets) {
    const target = previousPoolTargets.get(pool.id)!;
    const originals = previous.filter(item => item.id === pool.id).flatMap(item => item.options);
    const customized = pool.options.filter(option =>
      !originals.some(original => original.id === option.id && sameLegacyCard(option, original, pool.id)));
    edits.set(target, [...(edits.get(target) ?? []), ...customized]);
  }
  const ids = new Set(retained.flatMap(pool => [pool.id, ...pool.options.map(option => option.id)]));
  for (const options of edits.values()) options.forEach(option => ids.add(option.id));
  const remainingSlots = 30 - retained.length;
  const missing = templates.filter(pool => !ids.has(pool.id));
  const chosen = new Set([
    ...missing.filter(pool => edits.get(pool.id)?.length),
    ...missing.filter(pool => !edits.get(pool.id)?.length),
  ].slice(0, remainingSlots).map(pool => pool.id));

  // Avoid losing custom cards in exceptionally large backups that cannot fit the merged layout.
  for (const [id, custom] of edits) {
    if (!custom.length) continue;
    const existing = retained.find(pool => pool.id === id);
    if ((!existing && !chosen.has(id)) || custom.length + (existing?.options.length ?? 0) > 200) return config;
  }

  chosen.forEach(id => ids.add(id));
  const updated = retained.map(pool => {
    const custom = edits.get(pool.id);
    return custom?.length ? { ...pool, options: [...pool.options, ...custom] } : pool;
  });
  const additions = templates.filter(pool => chosen.has(pool.id)).map(pool => {
    const custom = edits.get(pool.id) ?? [];
    const stock = pool.options.slice(0, 200 - custom.length).map(option => reserveOptionId(option, ids));
    return { ...pool, options: [...stock, ...custom] };
  });
  const pools = [...updated, ...additions];

  const board = syncBoard(config.board, pools);
  board.pools = board.pools.map(rule => {
    if (!chosen.has(rule.poolId)) return rule;
    const source = config.board.pools.find(original => original.poolId === rule.poolId)
      ?? config.board.pools.find(original => previousPoolTargets.get(original.poolId) === rule.poolId);
    return source ? { ...source, poolId: rule.poolId }
      : { ...rule, enabled: rule.poolId !== penaltyPoolId };
  });
  return { ...config, pools, board };
}

function upgradeConfig(config: Config, version: number): Config {
  const catalog = version < 7 ? upgradeCatalog(config) : config;
  const upgraded = version < 8 ? upgradeDefaults(catalog) : catalog;
  return version < 9
    ? { ...upgraded, penaltyPools: upgraded.pools.some(pool => pool.id === penaltyPoolId) ? [{ poolId: penaltyPoolId, weight: 1 }] : [] }
    : upgraded;
}

function validatePenaltyPools(value: PenaltyPoolRule[], poolIds: Set<string>): PenaltyPoolRule[] {
  if (!Array.isArray(value)) throw new Error('惩罚池设置须为包含卡池 ID 与权重的数组。');
  const used = new Set<string>();
  return value.map(rule => {
    if (!rule || !poolIds.has(rule.poolId) || used.has(rule.poolId)) {
      throw new Error('惩罚池引用了无效或重复的卡池 ID。');
    }
    if (!Number.isFinite(rule.weight) || rule.weight < 0 || rule.weight > 1_000_000) {
      throw new Error('惩罚池权重须为 0–1000000 之间的数字。');
    }
    used.add(rule.poolId);
    return { poolId: rule.poolId, weight: rule.weight };
  });
}

function checkOptionDetails(option: Option): Pick<Option, 'measure' | 'restrictions' | 'materials' | 'materialDraw' | 'penaltyTrigger'> {
  const details: Pick<Option, 'measure' | 'restrictions' | 'materials' | 'materialDraw' | 'penaltyTrigger'> = {};
  const { measure, restrictions, materials, materialDraw, penaltyTrigger } = option;
  if (measure !== undefined) {
    if (!measure || !measureUnits.includes(measure.unit) || !Number.isInteger(measure.min)
      || !Number.isInteger(measure.max) || measure.min < 1 || measure.max > 10000 || measure.min > measure.max) {
      throw new Error(`「${option.text}」的次数或时长范围无效，请填写 1–10000 的整数，且最小值不大于最大值。`);
    }
    details.measure = { unit: measure.unit, min: measure.min, max: measure.max };
  }
  if (restrictions !== undefined) {
    if (!Array.isArray(restrictions) || restrictions.some(line => typeof line !== 'string' || line.trim().length > 200)
      || restrictions.filter(line => line.trim()).length > 30) {
      throw new Error(`「${option.text}」的额外限制无效，每项最多 30 条，每条最多 200 字。`);
    }
    const lines = [...new Set(restrictions.map(line => line.trim()).filter(Boolean))];
    if (lines.length) details.restrictions = lines;
  }
  if (materials !== undefined) {
    if (!Array.isArray(materials) || !materials.every(isMaterialPath)) {
      throw new Error(`「${option.text}」的素材类别须为路径数组，例如 ["titles.light"]。`);
    }
    if (materials.length) details.materials = [...new Set(materials)];
  }
  if (materialDraw !== undefined) {
    if (!materialDraw || (materialDraw.mode !== 'each' && materialDraw.mode !== 'one')) {
      throw new Error('素材抽取方式须为 each 或 one。');
    }
    const { mode, counts } = materialDraw;
    if (counts !== undefined && (!counts || typeof counts !== 'object' || Array.isArray(counts))) {
      throw new Error('素材抽取条数须按素材池路径填写。');
    }
    const entries = Object.entries(counts ?? {});
    for (const [path, count] of entries) {
      if (!details.materials?.includes(path) || !Number.isSafeInteger(count) || count < 1) {
        throw new Error(`「${path}」须勾选为素材类别，且抽取条数须为正整数。`);
      }
    }
    if (details.materials?.length) {
      details.materialDraw = { mode, ...(entries.length && { counts: Object.fromEntries(entries) }) };
    }
  }
  if (penaltyTrigger !== undefined) {
    if (typeof penaltyTrigger !== 'string' || penaltyTrigger.trim().length > penaltyTriggerLimit) {
      throw new Error(`「${option.text}」的惩罚触发条件须为不超过 ${penaltyTriggerLimit} 个字符的文本。`);
    }
    const trigger = penaltyTrigger.trim();
    if (trigger) details.penaltyTrigger = trigger;
  }
  return details;
}

export const isImageIcon = (icon: string) => /^data:image\/(png|jpeg|webp);base64,/.test(icon);
export function validIcon(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  if (value.startsWith('ph:')) return Boolean(builtinIcon(value));
  if (isImageIcon(value)) return value.length <= 150_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  return !value.startsWith('data:') && Array.from(value).length <= 16;
}
export function validateConfig(value: unknown): Config {
  if (!value || typeof value !== 'object') throw new Error('文件内容不是有效配置');
  const v = value as Omit<Config, 'version'> & { version: number };
  if (![1,2,3,4,5,6,7,8,9,10].includes(v.version) || !Array.isArray(v.pools) || v.pools.length < 1 || v.pools.length > 30) throw new Error('配置版本不支持，或卡池数量不在 1–30 之间');
  const ids = new Set<string>();
  const checkId = (id: unknown) => { if (typeof id !== 'string' || !id || id.length > 100 || ids.has(id)) throw new Error('卡池或选项的 ID 无效或重复'); ids.add(id); return id; };
  const pools = v.pools.map(p => {
    if (!p || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 80 || !Array.isArray(p.options) || p.options.length > 200) throw new Error('卡池名称或选项列表无效');
    return { id: checkId(p.id), name: p.name.trim(), options: p.options.map(o => {
      if (!o || typeof o.text !== 'string' || !o.text.trim() || o.text.length > 500 || typeof o.weight !== 'number' || !Number.isFinite(o.weight) || o.weight < 0 || o.weight > 1000000 || typeof o.enabled !== 'boolean') throw new Error('选项内容、启用状态或权重无效');
      return { id: checkId(o.id), text: o.text.trim(), weight: o.weight, enabled: o.enabled, ...checkOptionDetails(o) };
    }) };
  });
  const theme = validateTheme(v.theme);
  const roles = validateRoleNames(v.roles);
  const audio = validateAudioSettings(v.audio), speech = validateSpeechSettings(v.speech);
  const poolIds = new Set(pools.map(pool => pool.id));
  const penaltyPools = v.version < 9 ? [] : validatePenaltyPools(v.penaltyPools, poolIds);
  const config = { version: 10 as const, pools, penaltyPools, theme, roles, audio, speech };
  if (v.version === 1) return upgradeConfig({ ...config, board: defaultBoard(pools) }, v.version);
  const b=v.board;
  if (!b || !Array.isArray(b.pools) || b.pools.length !== pools.length || !b.specials || !b.icons) throw new Error('飞行棋配置不完整');
  if (b.showLabels !== undefined && typeof b.showLabels !== 'boolean') throw new Error('格子文字显示设置无效');
  const checkRule = (r: TileRule): TileRule => {
    if (!r || !validIcon(r.icon) || typeof r.enabled !== 'boolean' || typeof r.weight !== 'number' || !Number.isFinite(r.weight) || r.weight < 0 || r.weight > 1_000_000) throw new Error('棋盘图标、权重或启用状态无效');
    return {icon:r.icon.trim(),weight:r.weight,enabled:r.enabled};
  };
  const ruleIds=new Set<string>();
  const rules=b.pools.map(r=>{
    if (!poolIds.has(r.poolId) || ruleIds.has(r.poolId)) throw new Error('棋盘引用了无效或重复的卡池');
    ruleIds.add(r.poolId); return {...checkRule(r),poolId:r.poolId};
  });
  const specials=Object.fromEntries(specialTypes.map(type=>[type,checkRule(b.specials[type])])) as BoardConfig['specials'];
  const icons=Object.fromEntries((['start','finish','player'] as const).map(key=>{
    if (!validIcon(b.icons[key])) throw new Error('棋盘装饰图标无效');return [key,b.icons[key].trim()];
  })) as BoardConfig['icons'];
  return upgradeConfig({ ...config, board: { pools: rules, specials, icons, showLabels: b.showLabels ?? false } }, v.version);
}

const builtInConfig = validateConfig(defaultPreset);

const [earlierPresetSnapshots, previousPresetSnapshots] = (() => {
  const pools = suggestedPools();
  const board = defaultBoard(pools);
  board.pools.forEach(rule => { rule.enabled = rule.poolId !== penaltyPoolId; });
  const fourPoolPreset = validateConfig({ version: 8, pools, board });
  const sixPoolPreset = structuredClone(builtInConfig);
  // The previous six-pool presets shared the current card IDs and text.
  for (const pool of sixPoolPreset.pools) {
    for (const card of pool.options) {
      delete card.materialDraw;
      if (card.id === 'penalty-medium-10' || card.id === 'penalty-heavy-09') {
        card.materials = card.materials?.filter(path => path !== 'roleplay.animal_commands.cat');
      }
    }
  }
  const previousSnapshots = new Set([JSON.stringify(sixPoolPreset)]);
  const penaltyIds = new Set(sixPoolPreset.penaltyPools.map(rule => rule.poolId));
  for (const rule of sixPoolPreset.board.pools) {
    if (penaltyIds.has(rule.poolId)) rule.weight = 3;
  }
  for (const pool of sixPoolPreset.pools) {
    for (const card of pool.options) delete card.materials;
  }
  const earlierSnapshots = new Set([JSON.stringify(fourPoolPreset), JSON.stringify(sixPoolPreset)]);
  const previousBindings = new Map([
    ['preset-training-v7-4', ['service_tasks.light', 'titles.light']],
    ['preset-training-v7-22', ['titles.light']],
    ['penalty-medium-14', ['copy_lines.medium']],
  ]);
  for (const pool of sixPoolPreset.pools) {
    for (const card of pool.options) {
      const paths = previousBindings.get(card.id);
      if (paths) card.materials = paths;
    }
  }
  previousSnapshots.add(JSON.stringify(validateConfig(sixPoolPreset)));
  return [earlierSnapshots, previousSnapshots] as const;
})();

export function startupConfig(saved: string | null): Config {
  if (!saved) return defaults();
  try {
    const value = JSON.parse(saved);
    const config = validateConfig(value);
    const snapshot = JSON.stringify(config);
    if (previousPresetSnapshots.has(snapshot) || (value.version < 10 && earlierPresetSnapshots.has(snapshot))) return defaults();
    return config;
  } catch {
    return defaults();
  }
}

export function weightedPick<T extends {weight:number}>(entries: T[], random = Math.random): T | null {
  const eligible=entries.filter(e=>e.weight>0);
  const total=eligible.reduce((sum,e)=>sum+e.weight,0);
  let point=random()*total;
  for(const entry of eligible){point-=entry.weight;if(point<0)return entry;}
  return eligible[eligible.length-1]??null;
}
export function draw(pool: Pool, history: string[], random = Math.random): Option | null {
  const active = pool.options.filter(o => o.enabled && o.weight > 0 && o.text.trim());
  if (!active.length) return null;
  const activeIds = new Set(active.map(o => o.id));
  const recent = new Set(history.filter(id => activeIds.has(id)).slice(0, Math.min(3, active.length - 1)));
  const eligible = active.filter(o => !recent.has(o.id));
  return weightedPick(eligible.length ? eligible : active,random);
}
export type Cell = { type:'pool'; poolId:string } | { type:'forward'|'backward'; steps:number } | { type:'chance' };
export function boardPoolRules(config: Config): PoolRule[] {
  return config.board.pools.filter(r=>r.enabled&&r.weight>0&&config.pools.some(p=>p.id===r.poolId&&hasOptions(p)));
}
export function boardEntries(config: Config): {type:'pool'|SpecialType;poolId?:string;weight:number}[] {
  const pools=boardPoolRules(config);
  return [...pools.map(p=>({type:'pool' as const,poolId:p.poolId,weight:p.weight})),...specialTypes.filter(type=>type!=='chance'||pools.length>0).filter(type=>config.board.specials[type].enabled&&config.board.specials[type].weight>0).map(type=>({type,weight:config.board.specials[type].weight}))];
}
export function makeBoard(length: number, config: Config, random = Math.random): Cell[] {
  const entries=boardEntries(config);
  if (!entries.length) throw new Error('没有可用的棋盘格子，请在棋盘设置中启用卡池或特殊格，并设置正数权重。');
  return Array.from({length:length-2},()=>{
    const entry=weightedPick(entries,random)!;
    if (entry.type==='pool') return {type:'pool',poolId:entry.poolId!};
    if (entry.type==='forward'||entry.type==='backward') {
      const min=length===50?2:1,max=length===20?3:length===35?4:6;
      return {type:entry.type,steps:min+Math.floor(random()*(max-min+1))};
    }
    return {type:entry.type};
  });
}
export const move = (position: number, steps: number, length: number) => Math.max(0, Math.min(length - 1, position + steps));
export type MovePlan = { dicePath:number[]; bonus:{type:'forward'|'backward';amount:number;path:number[]}|null; position:number; cell:Cell|'start'|'finish' };
export function walkPath(from: number, to: number): number[] {
  const direction = Math.sign(to - from);
  return Array.from({length:Math.abs(to-from)},(_,i)=>from+(i+1)*direction);
}
export function planMove(board: {position:number;length:number;cells:Cell[]}, dice:number): MovePlan {
  const landing=move(board.position,dice,board.length),dicePath=walkPath(board.position,landing);
  let position=landing,bonus:MovePlan['bonus']=null;
  const cell=board.cells[landing-1];
  if (landing<board.length-1&&(cell?.type==='forward'||cell?.type==='backward')) {
    position=move(landing,cell.type==='forward'?cell.steps:-cell.steps,board.length);
    bonus={type:cell.type,amount:cell.steps,path:walkPath(landing,position)};
  }
  return {dicePath,bonus,position,cell:position===0?'start':position===board.length-1?'finish':board.cells[position-1]};
}
