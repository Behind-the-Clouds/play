export function ConfigGuide({ onTemplate }: { onTemplate: () => void }) {
  return <details className="config-guide">
    <summary>配置文件怎么填</summary>
    <p>下载完整的推荐配置模板，再用文本编辑器修改。也可以直接在下方改卡片并保存，然后从「备份与记录」导出 JSON。</p>
    <button type="button" className="outline" onClick={onTemplate}>下载配置模板</button>
    <ul>
      <li>每个卡池在 <code>pools</code> 中有一项。<code>name</code> 是显示名称，把卡片写入对应的 <code>options</code> 数组。</li>
      <li>每张卡需要 <code>id</code>、<code>text</code>、<code>weight</code> 和 <code>enabled</code>。ID 在整个文件内唯一。权重 2 是权重 1 的两倍，填 0 或 <code>false</code> 可停抽。</li>
      <li><code>measure</code>、<code>restrictions</code> 和 <code>penaltyTrigger</code> 可省略。次数或时长在整数区间内抽，包含两端，限制从数组中抽一条。</li>
      <li>惩罚池在模板里是 <code>preset-penalty</code>。可在它的 <code>options</code> 中修改、删除或添加惩罚卡。各类挑战的触发条件写在 <code>penaltyTrigger</code> 中。</li>
      <li>改卡片时，保留文件其它字段。若新增或删除整个池，最好用页面编辑器，它会同步棋盘引用。</li>
    </ul>
    <p>下面是一张可放进任意挑战池 <code>options</code> 数组里的卡片。</p>
    <pre>{JSON.stringify({
      id: 'my-card-01',
      text: '主动方说出口令，被动方按顺序回应。',
      weight: 1,
      enabled: true,
      measure: { unit: '次', min: 2, max: 4 },
      restrictions: ['每次只说一个词', '先复述再回应'],
      penaltyTrigger: '被动方抢答，或漏了一条口令。',
    }, null, 2)}</pre>
    <p>保存为 UTF-8 的 <code>.json</code> 文件，使用双引号，不要加注释或尾逗号。回到「备份与记录」导入，确认后点「保存配置」。</p>
  </details>;
}
