import { useRef, type Dispatch, type SetStateAction } from 'react';
import { type Config, type Pool, type BoardConfig, boardEntries, cellLabels, hasOptions, isPenaltyPool, specialTypes, syncBoard, defaultBoard, uid, withRecommendedPools } from './engine';
import { IconField } from './Icons';
import { CardOptionEditor } from './CardOptionEditor';
import { ThemeEditor } from './ThemeEditor';
import { AudioEditor } from './AudioEditor';
import { ConfigGuide } from './ConfigGuide';
import type { useGameAudio } from './gameAudio';
import { roleNameLimit } from './roles';

export type SettingsTab = 'cards' | 'board' | 'theme' | 'audio';

export function ConfigEditor({draft,setDraft,tab,setTab,onSave,onClose,onImport,onExport,onTemplate,onLoadPreset,onClearHistory,notice,sound}: {
  draft:Config;setDraft:Dispatch<SetStateAction<Config|null>>;tab:SettingsTab;setTab:(tab:SettingsTab)=>void;onSave:()=>void;onClose:()=>void;onImport:(file?:File)=>Promise<void>;onExport:()=>void;onTemplate:()=>void;onLoadPreset:()=>void;onClearHistory:()=>void;notice:string;sound:ReturnType<typeof useGameAudio>;
}) {
  const file=useRef<HTMLInputElement>(null);
  const updatePool=(id:string,change:(pool:Pool)=>Pool)=>setDraft({...draft,pools:draft.pools.map(p=>p.id===id?change(p):p)});
  const replacePools = (pools: Pool[]) => setDraft({
    ...draft, pools, board: syncBoard(draft.board, pools),
    penaltyPools: draft.penaltyPools.filter(rule => pools.some(pool => pool.id === rule.poolId)),
  });
  function setPenaltyPool(id: string, enabled: boolean) {
    const penaltyPools = enabled ? [...draft.penaltyPools, { poolId: id, weight: 1 }]
      : draft.penaltyPools.filter(rule => rule.poolId !== id);
    setDraft({ ...draft, penaltyPools });
  }
  function setPenaltyWeight(id: string, weight: number) {
    setDraft({ ...draft, penaltyPools: draft.penaltyPools.map(rule => rule.poolId === id ? { ...rule, weight } : rule) });
  }
  const updateBoard=(board:BoardConfig)=>setDraft({...draft,board});
  const recommendations = tab === 'cards' ? withRecommendedPools(draft) : draft;
  const entries=boardEntries(draft),total=entries.reduce((sum,e)=>sum+e.weight,0);
  const share=(weight:number)=>total?`${(weight/total*100).toFixed(1)}%`:'0%';
  const entryWeight=(type:string,poolId?:string)=>entries.find(e=>e.type===type&&(!poolId||e.poolId===poolId))?.weight??0;
  return <div className="overlay" onClick={onClose}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><h2 id="settings-title">自定义设置</h2></div><button className="close" aria-label="关闭设置" onClick={onClose}>×</button></div>
    <div className="settings-tabs" role="tablist" aria-label="设置类别"><button role="tab" aria-selected={tab==='cards'} onClick={()=>setTab('cards')}>卡池选项</button><button role="tab" aria-selected={tab==='board'} onClick={()=>setTab('board')}>飞行棋设置</button><button role="tab" aria-selected={tab==='theme'} onClick={()=>setTab('theme')}>外观主题</button><button role="tab" aria-selected={tab==='audio'} onClick={()=>setTab('audio')}>音效与朗读</button></div>
    {tab==='audio'?<AudioEditor audio={draft.audio} speech={draft.speech} voices={sound.voices} canSpeak={sound.canSpeak} reading={Boolean(sound.reading)} speechMessage={sound.speechMessage}
      onAudio={audio=>setDraft(current=>current&&({...current,audio}))} onSpeech={speech=>setDraft(current=>current&&({...current,speech}))}
      onPreviewSound={(event,audio)=>sound.play(event,audio,true)} onVerifySound={sound.loadSound}
      onPreviewSpeech={speech=>sound.speak('抽卡结果。主动方给出约定的口令，被动方依次回应。次数，三次。',speech)} onStop={sound.stopSpeech}/>:tab==='theme'?<ThemeEditor theme={draft.theme} onChange={theme=>setDraft({...draft,theme})}/>:tab==='cards'?<div role="tabpanel">
      <fieldset className="role-settings">
        <legend>双方称呼</legend>
        <div className="role-fields">
          <label>主动方称呼<input value={draft.roles.active} maxLength={roleNameLimit} placeholder="主动方" onChange={e=>setDraft({...draft, roles:{...draft.roles, active:e.target.value}})}/></label>
          <label>被动方称呼<input value={draft.roles.passive} maxLength={roleNameLimit} placeholder="被动方" onChange={e=>setDraft({...draft, roles:{...draft.roles, passive:e.target.value}})}/></label>
        </div>
        <p className="field-hint">留空时显示「主动方」和「被动方」。在卡片、额外限制和惩罚条件中使用这两个词，抽取时会换成这里的称呼。</p>
      </fieldset>
      <fieldset className="role-settings">
        <legend>惩罚池</legend>
        <div className="penalty-pool-choices">
          {draft.pools.map(pool => {
            const rule = draft.penaltyPools.find(item => item.poolId === pool.id);
            return <div className="penalty-pool-choice" key={pool.id}>
              <label className="show-labels-choice">
                <input type="checkbox" checked={Boolean(rule)} onChange={event => setPenaltyPool(pool.id, event.target.checked)}/>
                <span>{pool.name}</span>
              </label>
              {rule && <label className="penalty-weight">抽取权重
                <input type="number" min="0" max="1000000" step="any" aria-label={`${pool.name}惩罚池权重`}
                  value={rule.weight} onChange={event => setPenaltyWeight(pool.id, Number(event.target.value))}/>
              </label>}
            </div>;
          })}
        </div>
        <p className="field-hint">可多选。追抽先按池权重选池，再按卡片权重和去重规则抽卡。权重 3 的池是权重 1 的池的三倍，权重为 0 或无可抽卡片的池不参与追抽。</p>
      </fieldset>
      <p className="editor-note">关闭选项可暂时停抽，删除则会移除卡片。权重决定卡池内的相对概率，0 不参与抽取。飞行棋用哪些卡池，可在「飞行棋设置」指定。</p>
      <ConfigGuide onTemplate={onTemplate}/>
      {recommendations !== draft && <button className="outline add-presets" type="button" onClick={()=>setDraft(recommendations)}>补充缺少的推荐卡池</button>}
      <div className="edit-pools">{draft.pools.map(p=><details className="edit-pool" key={p.id}>
        <summary className="pool-summary"><strong>{p.name}</strong><small>{p.options.length} 张卡</small></summary>
        <div className="pool-head"><label>卡池名称<input value={p.name} maxLength={80} onChange={e=>updatePool(p.id,x=>({...x,name:e.target.value}))}/></label><button disabled={draft.pools.length===1} onClick={()=>replacePools(draft.pools.filter(x=>x.id!==p.id))}>删除卡池</button></div>
        {isPenaltyPool(draft, p.id) && <p className="field-hint penalty-editor-hint">请先筛选双方同意的惩罚，可停用或删除卡片，也可以添加新卡。</p>}
        {p.options.length > 0 && <div className="option-head"><span>启用</span><span>选项内容</span><span>权重</span><span/></div>}
        {p.options.map((option,index)=><CardOptionEditor key={option.id} option={option} label={`${p.name}选项${index+1}`} allowPenalty={!isPenaltyPool(draft, p.id)}
          onChange={patch=>updatePool(p.id,pool=>({...pool,options:pool.options.map(item=>item.id===option.id?{...item,...patch}:item)}))}
          onRemove={()=>updatePool(p.id,pool=>({...pool,options:pool.options.filter(item=>item.id!==option.id)}))}/>)}
        <button className="add" disabled={p.options.length>=200} onClick={()=>updatePool(p.id,x=>({...x,options:[...x.options,{id:uid(),text:'新选项',weight:1,enabled:true}]}))}>＋ 添加选项</button>
      </details>)}<button className="add-pool" disabled={draft.pools.length>=30} onClick={()=>replacePools([...draft.pools,{id:uid(),name:'新卡池',options:[{id:uid(),text:'新选项',weight:1,enabled:true}]}])}>＋ 添加卡池</button></div>
    </div>:<div role="tabpanel">
      <div className="editor-note">以下权重控制随机地图中的格子占比，实际触发频率受骰子和路线影响。机会格会按同一组卡池权重选择卡池；卡池内部仍使用选项权重和智能去重。文字显示在保存后立即应用；其它设置用于下一局。</div>
      <div className="board-appearance-settings"><div><h3>棋盘外观</h3><label className="show-labels-choice"><input type="checkbox" checked={draft.board.showLabels} onChange={e=>updateBoard({...draft.board,showLabels:e.target.checked})}/>显示格子名称</label><p className="field-hint">默认隐藏名称，保留编号与移动步数；悬停格子可查看名称。</p></div><button className="outline" onClick={()=>{const preset=defaultBoard(draft.pools);updateBoard({...draft.board,pools:draft.board.pools.map((r,i)=>({...r,icon:preset.pools[i].icon})),specials:Object.fromEntries(specialTypes.map(type=>[type,{...draft.board.specials[type],icon:preset.specials[type].icon}])) as BoardConfig['specials'],icons:preset.icons});}}>使用默认 Phosphor 图标</button></div>
      <h3 className="settings-heading">使用的卡池 <small>选择任意数量的卡池</small></h3>
      {draft.pools.map(p=>{const r=draft.board.pools.find(r=>r.poolId===p.id)!;const change=(patch:Partial<typeof r>)=>updateBoard({...draft.board,pools:draft.board.pools.map(x=>x.poolId===p.id?{...x,...patch}:x)});return <div className="board-rule" key={p.id}><div className="rule-title"><label><input type="checkbox" checked={r.enabled} aria-label={`飞行棋使用${p.name}`} onChange={e=>change({enabled:e.target.checked})}/>{p.name}</label><span className="rule-share">地图占比约 {share(entryWeight('pool',p.id))}</span></div><div className="rule-fields"><IconField label={p.name} value={r.icon} onChange={icon=>change({icon})}/><label className="weight-field">出现权重<input type="number" min="0" max="1000000" step="any" aria-label={`${p.name}棋盘出现权重`} value={r.weight} onChange={e=>change({weight:Number(e.target.value)})}/></label></div>{r.enabled&&!hasOptions(p)&&<p className="field-error">此卡池没有可抽选项，暂不参与地图生成和机会格。</p>}</div>;})}
      <h3 className="settings-heading">其它格子 <small>图标与出现权重</small></h3>
      {specialTypes.map(type=>{const r=draft.board.specials[type];const change=(patch:Partial<typeof r>)=>updateBoard({...draft.board,specials:{...draft.board.specials,[type]:{...r,...patch}}});return <div className="board-rule" key={type}><div className="rule-title"><label><input type="checkbox" checked={r.enabled} aria-label={`启用${cellLabels[type]}格`} onChange={e=>change({enabled:e.target.checked})}/>{cellLabels[type]}</label><span className="rule-share">地图占比约 {share(entryWeight(type))}</span></div><div className="rule-fields"><IconField label={cellLabels[type]} value={r.icon} onChange={icon=>change({icon})}/><label className="weight-field">出现权重<input type="number" min="0" max="1000000" step="any" aria-label={`${cellLabels[type]}格出现权重`} value={r.weight} onChange={e=>change({weight:Number(e.target.value)})}/></label></div>{(type==='forward'||type==='backward')&&<p className="field-hint">格子正中显示放大的固定步数；这里的图标用于图例。</p>}{type==='chance'&&r.enabled&&!entries.some(e=>e.type==='pool')&&<p className="field-error">至少启用一个有可抽选项且权重大于 0 的卡池，机会格才会出现。</p>}</div>;})}
      <h3 className="settings-heading">其它图标 <small>内置图标库、文字、Emoji，或上传图片</small></h3>
      <div className="decor-icons">{([['start','起点'],['finish','终点'],['player','棋子']] as const).map(([key,label])=><div className="board-rule" key={key}><label className="decor-label">{label}</label><IconField label={label} value={draft.board.icons[key]} onChange={icon=>updateBoard({...draft.board,icons:{...draft.board.icons,[key]:icon}})}/></div>)}</div>
      {!total&&<p className="field-error">当前没有可生成的格子，开始新棋局前请至少启用一种有效格子。</p>}
    </div>}
    <details className="config-data-actions">
      <summary>备份与记录</summary>
      <div>
        <button className="outline" onClick={onExport}>导出 JSON</button>
        <button className="outline" onClick={()=>file.current?.click()}>导入 JSON</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e=>{void onImport(e.target.files?.[0]);e.target.value='';}}/>
        <button className="outline" onClick={onLoadPreset}>恢复内置预设</button>
        <button className="text-button" onClick={onClearHistory}>清除去重记录</button>
      </div>
    </details>
    <div className="modal-footer"><button className="text-button" onClick={onClose}>取消</button><button className="gold-button" onClick={onSave}>保存配置</button></div>{notice&&<p className="modal-notice" role="status">{notice}</p>}
  </section></div>;
}
