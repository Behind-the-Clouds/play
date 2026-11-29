import type { Measure, Pool } from './engine';
import { preset } from './presetPools';

const times = (min: number, max: number): Measure => ({ unit: '次', min, max });
const seconds = (min: number, max: number): Measure => ({ unit: '秒', min, max });
const minutes = (min: number, max: number): Measure => ({ unit: '分钟', min, max });

const starterCards = new Map([
  ['选项 A', ['一起听一首歌', '分享一个小故事', '进行一次深呼吸', '选择一项轻松活动']],
  ['选项 B', ['休息片刻', '喝一杯水', '互相说一句鼓励的话', '自由选择一项活动']],
]);

export function isLegacyStarterPool(pool: Pool): boolean {
  // The earliest starter pools had randomly generated IDs.
  const cards = starterCards.get(pool.name);
  return Boolean(cards && cards.length === pool.options.length && pool.options.every((card, index) =>
    card.text === cards[index] && card.weight === 1 && card.enabled && !card.measure && !card.restrictions && !card.penaltyTrigger));
}

// The original cards identify untouched v4 pools without overwriting edits or deletions.
export const legacyAdultPools = [
    preset('preset-command', '大圈 · 角色与指令', [
      { text: '一方发出「靠近、停住或退开」的指令，另一方按约定回应。', measure: times(2, 5), restrictions: ['每次指令前先叫对方的称呼', '每条指令最多三个字'] },
      { text: '选一个今晚专属的称呼。被叫到时，要用约定的句子回应。', measure: times(2, 4), restrictions: ['轻声回应', '回应时看着对方'] },
      { text: '指令方指定一个舒服的姿势，对方保持姿势，直到听到释放口令。', measure: seconds(10, 25), restrictions: ['双手保持自由', '允许随时换成坐姿'] },
      { text: '轮流说出一个自己愿意尝试的指令，让对方从中挑一个执行。', measure: times(2, 3) },
      { text: '即兴扮演陌生人初次见面，由一方主动搭话，另一方设定接近的节奏。', measure: minutes(1, 3), restrictions: ['用虚构名字', '只许用问句开启话题'] },
      { text: '做一个简短的服从游戏。用约定的手势请求靠近，由对方用手势回应。', measure: times(2, 4), restrictions: ['全程使用手势', '每次交换主导方'] },
      { text: '一方出题，另一方从「说一句夸奖」和「做一个逗笑动作」里选一项作为小惩罚。', measure: times(1, 3), restrictions: ['不能用外貌评价', '每轮换一个答案'] },
      { text: '用指令方指定的语气说一句自己真心想对对方说的话。', measure: times(1, 3), restrictions: ['只说一句短句', '说完由对方决定是否交换角色'] },
    ]),
    preset('preset-sensory', '大圈 · 感官与道具', [
      { text: '一方闭眼，听另一方在不同方向轻声说话，猜声音来自哪边。', measure: times(2, 5), restrictions: ['两人坐着进行', '每次只说一个字'] },
      { text: '用柔软布料轻扫对方事先选定的手背或前臂，请对方描述感受。', measure: times(2, 4), restrictions: ['每次只碰一个位置', '主动方全程保持安静'] },
      { text: '用丝带在对方手腕上系一个松松的装饰蝴蝶结，再由对方解开。', measure: times(1, 2), restrictions: ['只用一只手打结', '每轮交换角色'] },
      { text: '一方闭眼，由另一方把一件安全的小物件递到手里，只凭触感猜是什么。', measure: times(2, 4), restrictions: ['每件物品只猜一次', '先描述质感，再给答案'] },
      { text: '在对方掌心轻轻写一个字，让对方猜。', measure: times(2, 5), restrictions: ['写两人都熟悉的词', '猜错时给一个提示'] },
      { text: '由一方控制靠近的节奏，在对方同意后维持近距离对视。', measure: seconds(8, 20), restrictions: ['保持不接触', '用眼神示意何时结束'] },
      { text: '挑一首适合今晚的歌，让对方闭眼听一小段，然后说出一种感受。', measure: seconds(15, 40) },
      { text: '交换一件带有两人共同回忆的小物件，说说为什么挑它。', measure: times(1, 2) },
    ]),
];
