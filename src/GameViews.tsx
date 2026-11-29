import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { type Cell, type Config, type Pool, boardEntries, cellLabels } from './engine';
import { Icon } from './Icons';
import { builtinIcon } from './iconData';
import { spokenDraw, type DrawStage } from './drawStages';
import { isChallengePool } from './presetPools';
import { DICE_ROLL_MS, BOARD_STEP_MS, useGentleBoardFollow } from './motion';
import { ResultCountdown } from './ResultCountdown';

export type DrawPhase = 'shuffling' | 'revealing' | 'revealed';
export type BoardPhase = 'idle' | 'rolling' | 'paused' | 'moving' | 'resting' | 'landing' | 'drawing' | 'encounter';
export type Board = { config: Config; length: number; cells: Cell[]; position: number; turns: number; dice: number | null; message: string; event: string | null; log: string[] };
export type DrawState = { phase: DrawPhase; stage: DrawStage; completed: DrawStage[] };
export type PenaltyDraw = DrawState & { poolName: string };
export type CardDraw = { draw: DrawState; penaltyTrigger?: string; penalty?: PenaltyDraw };
export type Encounter = CardDraw & { pool: Pool; viaChance: boolean };
export type ResultReader = { supported: boolean; reading: string; message: string; speak: (text: string) => void; stop: () => void };
export const drawInProgress = (state?: DrawState) => state?.phase === 'shuffling' || state?.phase === 'revealing';

function DrawResult({ state }: { state?: DrawState }) {
  const { phase, stage, completed = [] } = state ?? {};
  const candidates = stage?.candidates ?? [];
  const reel = Array.from({ length: 12 }, (_, i) => candidates[i % candidates.length] ?? '等待揭晓');
  const announced = phase === 'shuffling' ? `正在抽取${stage?.label}` : stage ? `${stage.label}，${stage.value}` : '';
  const durationSeconds = stage?.durationSeconds ?? completed.find(item => item.durationSeconds !== undefined)?.durationSeconds;
  return <>
    {completed.length > 0 && <dl className="completed-draw">{completed.map(item => <div key={item.id} className={item.kind === 'material' ? 'completed-material' : undefined}>
      <dt>{item.label}</dt><dd>{item.value}</dd>
    </div>)}</dl>}
    {stage && <p className="draw-stage-label">{stage.label}</p>}
    <div className="reel-window" key={stage?.id ?? 'waiting'}>
      {phase === 'shuffling'
        ? <div className="option-reel" aria-hidden="true">{reel.map((line,i) => <span key={i}>{line}</span>)}</div>
        : <div className={`card-result ${stage ? 'revealed' : ''}`} key={!stage ? 'waiting' : stage.value}>{stage?.value ?? '等待揭晓'}</div>}
    </div>
    <span className="sr-only" role="status">{announced}</span>
    {phase === 'revealed' && durationSeconds !== undefined && <ResultCountdown durationSeconds={durationSeconds}/>}
  </>;
}

function ReadResult({ state, reader, penaltyTrigger }: { state: DrawState; reader: ResultReader; penaltyTrigger?: string }) {
  const text = spokenDraw([...state.completed, state.stage], penaltyTrigger);
  const reading = reader.reading === text;
  return <button data-quiet className="outline read-result" type="button" disabled={!reader.supported}
    title={reader.supported ? undefined : '当前浏览器不支持朗读'} onClick={reading ? reader.stop : () => reader.speak(text)}>
    <Icon value="ph:music"/>{reading ? '停止朗读' : '朗读结果'}
  </button>;
}

export function DrawCard({ pool, index, state, onDraw, onPenalty, isPenaltyPool, reader }: { pool: Pool; index?: number; state?: CardDraw; onDraw?: () => void; onPenalty?: () => void; isPenaltyPool: boolean; reader: ResultReader }) {
  const phase = state?.draw.phase;
  const penaltyBusy = drawInProgress(state?.penalty);
  const busy = drawInProgress(state?.draw) || penaltyBusy;
  const optionCount = pool.options.filter(option => option.enabled && option.weight > 0 && option.text.trim()).length;
  return <article className={`draw-card status-${phase ?? 'idle'}`} aria-busy={busy}>
    {index !== undefined && <>
      <div className="card-ornament" aria-hidden="true"><span>✧</span><i/><i/></div>
      <h2>{pool.name}</h2><div className="divider"><span>✦</span></div>
    </>}
    <DrawResult state={state?.draw}/>
    {state && phase === 'revealed' && !penaltyBusy && <ReadResult state={state.draw} reader={reader} penaltyTrigger={state.penaltyTrigger}/>}
    {state && phase === 'revealed' && !isPenaltyPool && (isChallengePool(pool.id) || state.penaltyTrigger) && <div className="penalty-followup">
      {state.penaltyTrigger && <><h3>惩罚触发条件</h3><p>{state.penaltyTrigger}</p></>}
      {state.penalty ? <div className={`penalty-result status-${state.penalty.phase}`}>
        <h3>惩罚结果 · {state.penalty.poolName}</h3>
        <DrawResult state={state.penalty}/>
        {state.penalty.phase === 'revealed' && <ReadResult state={state.penalty} reader={reader}/>}
      </div> : <>
        <button data-quiet type="button" className="outline" disabled={!onPenalty} onClick={onPenalty}>抽惩罚</button>
        <p className="field-hint">{onPenalty ? '双方确认触发后再抽，也可以跳过。' : '没有可用的惩罚池。请在「卡池选项」勾选有可抽卡片的池，并设置正数权重。'}</p>
      </>}
    </div>}
    {reader.message && <p className="field-hint" role="status">{reader.message}</p>}
    {onDraw && <>
      <p className="card-hint">{penaltyBusy ? '正在揭晓惩罚…' : busy ? `正在${phase === 'shuffling' ? '抽取' : '揭晓'}${state?.draw.stage.label ?? ''}…` : optionCount ? `${optionCount} 个可抽选项` : '暂无可抽选项，可在设置中添加并启用。'}</p>
      <button data-quiet className="gold-button" onClick={onDraw} disabled={busy || !optionCount}>{busy ? '抽取中…' : state ? '再抽一张' : '抽取一张'}</button>
    </>}
  </article>;
}

export function EncounterDialog({encounter,onClose,onPenalty,isPenaltyPool,reader}: {encounter:Encounter;onClose:()=>void;onPenalty?:()=>void;isPenaltyPool:boolean;reader:ResultReader}) {
  const id=useId(),dialog=useRef<HTMLElement>(null),confirm=useRef<HTMLButtonElement>(null);
  const ready=encounter.draw.phase==='revealed'&&!drawInProgress(encounter.penalty);
  useEffect(()=>{(ready?confirm.current:dialog.current)?.focus();},[ready]);
  function keys(event:KeyboardEvent) {
    if(event.key==='Escape'){event.preventDefault();if(ready)onClose();}
    if(event.key==='Tab'){
      event.preventDefault();
      const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = current < 0 ? (event.shiftKey ? buttons.length - 1 : 0) : (current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      (buttons[next] ?? dialog.current)?.focus();
    }
  }
  return <div className="encounter-backdrop"><section className="encounter-dialog" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={dialog} onKeyDown={keys}>
    <div className="encounter-heading"><span>{encounter.viaChance?'机会格抽卡':'卡池抽卡'}</span><h2 id={id}>{encounter.pool.name}</h2></div>
    <DrawCard pool={encounter.pool} state={encounter} onPenalty={onPenalty} isPenaltyPool={isPenaltyPool} reader={reader}/>
    <button className="gold-button encounter-confirm" ref={confirm} disabled={!ready} onClick={onClose}>{ready?'继续旅程':encounter.penalty?'正在抽惩罚…':'正在抽卡…'}</button>
  </section></div>;
}

function point(index:number){const row=Math.floor(index/5);return {row,col:row%2?4-index%5:index%5};}
function Dice({value,rolling}: {value:number|null;rolling:boolean}) {
  const rotations=['rotateX(0deg) rotateY(0deg)','rotateX(0deg) rotateY(-90deg)','rotateX(90deg) rotateY(0deg)','rotateX(-90deg) rotateY(0deg)','rotateX(0deg) rotateY(90deg)','rotateX(0deg) rotateY(180deg)'];
  const pips=[[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
  return <div className={`dice-stage ${rolling?'is-rolling':''}`} style={{'--dice-roll-time':`${DICE_ROLL_MS}ms`} as CSSProperties} aria-hidden="true"><div className="dice-shadow"/><div className="dice-shaker"><div className="dice-tumbler"><div className="dice-cube" style={{transform:rotations[(value||1)-1]}}>{pips.map((dots,i)=><div className={`dice-face face-${i+1}`} key={i}>{dots.map(dot=><i key={dot} style={{gridArea:`${Math.ceil(dot/3)} / ${(dot-1)%3+1}`}}/>)}</div>)}</div></div></div></div>;
}

export function BoardView({board,phase,onRoll,onNew}: {board:Board;phase:BoardPhase;onRoll:()=>void;onNew:()=>void}) {
  const busy=phase!=='idle',finished=board.position===board.length-1&&!busy;
  const rows=Math.ceil(board.length/5),current=point(board.position),scroll=useRef<HTMLDivElement>(null);
  const stopFollowing=useGentleBoardFollow(scroll,board.position),config=board.config;
  const route=Array.from({length:board.length},(_,i)=>{const p=point(i);return `${p.col*100+50},${p.row*100+50}`;});
  function appearance(cell:Cell|'start'|'finish') {
    if(typeof cell==='string')return {kind:cell,label:cell==='start'?'起点':'终点',icon:config.board.icons[cell],color:builtinIcon(config.board.icons[cell])?.color};
    if(cell.type==='pool'){
      const pool=config.pools.find(p=>p.id===cell.poolId),index=config.pools.findIndex(p=>p.id===cell.poolId),icon=config.board.pools.find(p=>p.poolId===cell.poolId)?.icon??'ph:cards';
      return {kind:'pool',label:pool?.name??'卡池',icon,color:builtinIcon(icon)?.color??['#ff809e','#6ee0b1','#65cafa','#bd95ff'][index%4]};
    }
    return {kind:cell.type,label:cell.type==='forward'||cell.type==='backward'?`${cellLabels[cell.type]}${cell.steps}步`:cellLabels[cell.type],icon:config.board.specials[cell.type].icon,color:builtinIcon(config.board.specials[cell.type].icon)?.color};
  }
  const legend=boardEntries(config).map(entry=>entry.type==='pool'?appearance({type:'pool',poolId:entry.poolId!}):appearance(entry.type==='forward'||entry.type==='backward'?{type:entry.type,steps:0}:{type:entry.type}));
  const progress=board.position/(board.length-1)*100;
  return <div className="board-game" style={{'--board-step-time':`${BOARD_STEP_MS}ms`} as CSSProperties}>
    <div className="board-map">
      <div className="map-legend" aria-label="棋盘图例">{legend.map((view,i)=><span key={i} title={view.label} className={`type-${view.kind}`} style={{'--cell-color':view.color} as CSSProperties}><Icon value={view.icon}/><span>{view.kind==='forward'||view.kind==='backward'?cellLabels[view.kind]:view.label}</span></span>)}</div>
      <div className="board-scroll" ref={scroll} onWheel={stopFollowing} onTouchStart={stopFollowing}><div className={`track-map ${finished?'journey-finished':''} ${config.board.showLabels?'':'no-tile-labels'}`} style={{aspectRatio:`5 / ${rows}`}} aria-label="蛇形路线棋盘">
        <svg className="route-lines" viewBox={`0 0 500 ${rows*100}`} aria-hidden="true"><polyline points={route.join(' ')} className="route-base"/><polyline points={route.slice(0,board.position+1).join(' ')} className="route-travelled"/></svg>
        {Array.from({length:board.length},(_,i)=>{
          const p=point(i),cell=i===0?'start':i===board.length-1?'finish':board.cells[i-1],view=appearance(cell),movement=typeof cell!=='string'&&(cell.type==='forward'||cell.type==='backward')?cell:null;
          return <div key={i} className={`map-cell type-${view.kind} ${i===board.position?'current':''} ${i<board.position?'visited':''}`} style={{left:`${p.col*20}%`,top:`${p.row/rows*100}%`,width:'20%',height:`${100/rows}%`,'--cell-color':view.color} as CSSProperties} title={view.label} aria-current={i===board.position?'step':undefined} aria-label={`第 ${i+1} 格，${view.label}${i===board.position?'，当前位置':''}`}><div className="tile-face"><span className="tile-number">{String(i+1).padStart(2,'0')}</span><span className={`tile-mark ${movement?'movement-amount':''}`}>{movement?<>{movement.type==='forward'?'+':'−'}{movement.steps}</>:<Icon value={view.icon}/>}</span>{config.board.showLabels&&<b>{movement?cellLabels[movement.type]:view.label}</b>}</div></div>;
        })}
        <div className={`player-token ${phase==='moving'?'is-moving':''}`} style={{left:`calc(${current.col*20+20}% - 14px)`,top:`calc(${current.row/rows*100}% + 12px)`}} aria-hidden="true"><Icon value={config.board.icons.player}/></div>
        {finished&&<div className="finish-sparks" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{'--spark':i} as CSSProperties}>✦</i>)}</div>}
      </div></div>
    </div>
    <aside className="journey-side" aria-label="游戏进度"><span className="side-round">回合<strong>{board.turns}</strong></span><div className="side-progress" role="progressbar" aria-label="旅程进度" aria-orientation="vertical" aria-valuemin={1} aria-valuemax={board.length} aria-valuenow={board.position+1}><span style={{height:`${progress}%`}}/></div><span className="side-position"><strong>{board.position+1}</strong><small>/ {board.length}</small></span></aside>
    <div className="board-controls"><div className="dice-control"><Dice value={board.dice} rolling={phase==='rolling'}/><span>{board.dice&&phase!=='rolling'?`${board.dice} 点`:'骰子'}</span></div><div className="current-action" role="status"><small>当前行动</small><strong>{board.message}</strong></div><button data-quiet={finished ? undefined : ''} className="gold-button" disabled={busy} onClick={finished?onNew:onRoll}>{phase==='rolling'?'掷骰中':phase==='paused'?'准备行进':phase==='moving'||phase==='resting'?'行进中':phase==='drawing'||phase==='encounter'?'卡池抽卡':phase==='landing'?'落格':finished?'再开一局':'掷骰子'}</button></div>
    <details className="board-rules"><summary>旅程记录与规则</summary><p>沿连线按编号前进，掷 1–6 点，越过终点直接抵达。每格短暂停留，落到卡池格后自动弹出抽卡；机会格按权重选择卡池。移动格执行固定步数，不连续触发移动。</p>{board.log.map((line,i)=><p key={i}>{line}</p>)}</details>
  </div>;
}
