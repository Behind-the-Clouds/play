export const soundEvents = {
  button: '点击控件',
  shuffle: '开始抽卡',
  reveal: '揭晓卡片',
  penalty: '揭晓惩罚',
  dice: '掷骰子',
  step: '棋子落格',
} as const;
export type SoundEvent = keyof typeof soundEvents;

type Tone = { label: string; wave: OscillatorType; notes: number[]; spacing: number; length: number };
export const tones = {
  tap: { label: '短点', wave: 'sine', notes: [660], spacing: .04, length: .07 },
  wood: { label: '木敲', wave: 'triangle', notes: [280, 160], spacing: .025, length: .055 },
  bubble: { label: '气泡', wave: 'sine', notes: [350, 600], spacing: .045, length: .11 },
  bead: { label: '玻璃珠', wave: 'sine', notes: [880, 1175], spacing: .04, length: .12 },
  click: { label: '复古按键', wave: 'square', notes: [520, 400], spacing: .02, length: .035 },
  cards: { label: '轻快洗牌', wave: 'triangle', notes: [220, 294, 330, 440], spacing: .045, length: .095 },
  slink: { label: '滑音阶', wave: 'sine', notes: [330, 392, 494, 587], spacing: .04, length: .125 },
  roll: { label: '骰子连响', wave: 'triangle', notes: [260, 190, 290, 210, 320], spacing: .06, length: .075 },
  softstep: { label: '软脚步', wave: 'sine', notes: [190, 130], spacing: .023, length: .06 },
  bell: { label: '清铃', wave: 'sine', notes: [880, 1319, 1760], spacing: .055, length: .22 },
  starlight: { label: '星光', wave: 'triangle', notes: [523, 659, 784, 1047], spacing: .065, length: .2 },
  rose: { label: '暖音', wave: 'sine', notes: [392, 523, 659], spacing: .07, length: .23 },
  chime: { label: '风铃', wave: 'sine', notes: [784, 1047, 932, 1175], spacing: .085, length: .18 },
  low: { label: '低音提示', wave: 'triangle', notes: [220, 262, 165], spacing: .078, length: .18 },
  drum: { label: '双击鼓点', wave: 'triangle', notes: [190, 155], spacing: .085, length: .09 },
  arcade: { label: '街机通关', wave: 'square', notes: [392, 523, 659, 784], spacing: .08, length: .10 },
} satisfies Record<string, Tone>;

export const recordedSounds = {
  'dice-table': { label: '骰子掷在桌面', file: 'dice-throw-1.wav', rate: 1.16 },
  'dice-quick': { label: '骰子短促滚动', file: 'dice-throw-2.wav', rate: 1 },
  'die-roll': { label: '单颗骰子滚动', file: 'die-throw.wav', rate: 1.27 },
  'dice-shake': { label: '骰子在手中摇晃', file: 'dice-shake.wav', rate: 1 },
  'card-fan': { label: '展开纸牌', file: 'card-fan.wav', rate: 1 },
  'card-place': { label: '纸牌落桌', file: 'card-place-1.wav', rate: 1 },
  'card-place-soft': { label: '轻放纸牌', file: 'card-place-2.wav', rate: 1 },
  'book-flip': { label: '翻动纸页', file: 'book-flip.wav', rate: 1 },
  'book-place': { label: '书本放下', file: 'book-place.wav', rate: 1 },
  'glass-clink': { label: '玻璃轻碰', file: 'glass-clink.wav', rate: 1 },
  'real-bell': { label: '真实铃声', file: 'bell-ding.wav', rate: 1 },
  'step-wood': { label: '木地板脚步', file: 'footstep-wood-1.wav', rate: 1 },
  'step-carpet': { label: '地毯脚步', file: 'footstep-carpet.wav', rate: 1 },
  'cloth-long': { label: '布料轻拂', file: 'cloth-1.wav', rate: 1 },
  'cloth-short': { label: '短促布料声', file: 'cloth-2.wav', rate: 1 },
} as const;

export type ToneId = keyof typeof tones;
export type RecordedSoundId = keyof typeof recordedSounds;
export type SoundChoice = ToneId | RecordedSoundId | 'off' | { name: string; data: string };
export type AudioSettings = { enabled: boolean; volume: number; events: Record<SoundEvent, SoundChoice> };
export type SpeechSettings = { autoRead: boolean; voiceURI: string; rate: number };
export const maxSoundBytes = 192 * 1024;
const mediaTypes = { mp3: 'mpeg', wav: 'wav', ogg: 'ogg', m4a: 'mp4', aac: 'aac', webm: 'webm' } as const;
const soundDataPattern = /^data:audio\/(?:mpeg|wav|ogg|mp4|aac|webm);base64,([A-Za-z0-9+/]+={0,2})$/;

export const defaultAudioSettings = (): AudioSettings => ({
  enabled: true,
  volume: 0.35,
  events: { button: 'book-place', shuffle: 'card-fan', reveal: 'card-place', penalty: 'real-bell', dice: 'dice-table', step: 'step-wood' },
});
export const defaultSpeechSettings = (): SpeechSettings => ({ autoRead: false, voiceURI: '', rate: 1 });

function isSoundChoice(value: unknown): value is SoundChoice {
  if (typeof value === 'string') return value === 'off' || Object.hasOwn(tones, value) || Object.hasOwn(recordedSounds, value);
  if (!value || typeof value !== 'object') return false;
  const { name, data } = value as { name?: unknown; data?: unknown };
  if (typeof name !== 'string' || !name.trim() || name.length > 120 || typeof data !== 'string'
    || data.length > maxSoundBytes / 3 * 4 + 32) return false;
  const payload = data.match(soundDataPattern)?.[1];
  if (!payload || payload.length % 4 !== 0) return false;
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return payload.length / 4 * 3 - padding <= maxSoundBytes;
}

export function validateAudioSettings(value: unknown): AudioSettings {
  if (value === undefined) return defaultAudioSettings();
  const settings = value as AudioSettings | null;
  if (!settings || typeof settings.enabled !== 'boolean' || !Number.isFinite(settings.volume)
    || settings.volume < 0 || settings.volume > 1 || !settings.events || typeof settings.events !== 'object') {
    throw new Error('音效配置无效。音量须为 0 到 1，每种事件须使用内置音效 ID、off 或本地音频。');
  }
  const events = defaultAudioSettings().events;
  for (const event of Object.keys(soundEvents) as SoundEvent[]) {
    const choice = settings.events[event];
    if (choice === undefined) continue;
    if (!isSoundChoice(choice)) throw new Error(`「${soundEvents[event]}」的音效配置无效，单个文件最多 192 KB。`);
    events[event] = typeof choice === 'string' ? choice : { name: choice.name.trim(), data: choice.data };
  }
  return { enabled: settings.enabled, volume: settings.volume, events };
}

export function validateSpeechSettings(value: unknown): SpeechSettings {
  if (value === undefined) return defaultSpeechSettings();
  const settings = value as SpeechSettings | null;
  if (!settings || typeof settings.autoRead !== 'boolean' || typeof settings.voiceURI !== 'string'
    || settings.voiceURI.length > 500 || !Number.isFinite(settings.rate) || settings.rate < 0.7 || settings.rate > 1.3) {
    throw new Error('朗读配置无效。语速须为 0.7 到 1.3。');
  }
  return { autoRead: settings.autoRead, voiceURI: settings.voiceURI, rate: settings.rate };
}

export async function readSoundFile(file: File): Promise<Extract<SoundChoice, object>> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!Object.hasOwn(mediaTypes, extension)) throw new Error('请选择 MP3、WAV、OGG、M4A、AAC 或 WebM 文件。');
  if (!file.size || file.size > maxSoundBytes) throw new Error('单个音效文件须大于 0 且不超过 192 KB。');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  const mime = mediaTypes[extension as keyof typeof mediaTypes];
  return { name: file.name.slice(0, 120), data: `data:audio/${mime};base64,${btoa(binary)}` };
}
