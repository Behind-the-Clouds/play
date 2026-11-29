import React, { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { type Config, type Pool, availablePenaltyPools, boardPoolRules, cellLabels, defaults, draw, hasOptions, isPenaltyPool, makeBoard, planMove, startupConfig, validateConfig, weightedPick } from './engine';
import { BoardView, DrawCard, EncounterDialog, drawInProgress, type Board, type BoardPhase, type CardDraw, type DrawState, type Encounter, type PenaltyDraw, type ResultReader } from './GameViews';
import { DICE_ROLL_MS, DICE_PAUSE_MS, BONUS_PAUSE_MS, animateWalk, useAnimationWait, useReducedMotion } from './motion';
import { ConfigEditor, type SettingsTab } from './ConfigEditor';
import { Icon } from './Icons';
import { drawStages, spokenDraw, type DrawStage } from './drawStages';
import { isChallengePool } from './presetPools';
import { renderRoleNames } from './roles';
import { useHearts } from './hearts';
import { useGameAudio } from './gameAudio';
import type { SoundEvent } from './audioSettings';
import './style.css';
import './themes.css';

type Histories=Record<string,string[]>;
type Screen='home'|'pools'|'draw'|'board-setup'|'board';
const CONFIG_KEY='night-v1-config',HISTORY_KEY='night-v1-history';
function readConfig():Config {try{return startupConfig(localStorage.getItem(CONFIG_KEY));}catch{return defaults();}}
function readHistory():Histories {try{const h=JSON.parse(localStorage.getItem(HISTORY_KEY)||'{}');if(!h||typeof h!=='object'||Array.isArray(h))return {};return Object.fromEntries(Object.entries(h).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,(v as unknown[]).filter((x):x is string=>typeof x==='string').slice(0,3)]));}catch{return {};}}
const newBoard=(length:number,source:Config):Board=>{const config=structuredClone(source);return {config,length,cells:makeBoard(length,config),position:0,turns:0,dice:null,message:'等待掷骰',event:null,log:[]};};
const describeDraw = (stages: DrawStage[]) => stages.map(stage => stage.kind === 'content' ? stage.value : `${stage.label} ${stage.value}`).join(' · ');

function App(){
  const [config,setConfig]=useState<Config>(readConfig),[history,setHistory]=useState<Histories>(readHistory);
  const [screen,setScreen]=useState<Screen>('home'),[selectedPool,setSelectedPool]=useState<string|null>(null);
  const [draft,setDraft]=useState<Config|null>(null),[settingsTab,setSettingsTab]=useState<SettingsTab>('cards'),[notice,setNotice]=useState('');
  const [draws,setDraws]=useState<Record<string,CardDraw>>({}),[board,setBoard]=useState<Board|null>(null),[boardPhase,setBoardPhase]=useState<BoardPhase>('idle'),[encounter,setEncounter]=useState<Encounter|null>(null);
  const historyRef=useRef(history),drawing=useRef(false),rolling=useRef(false);
  const wait=useAnimationWait(),reduced=useReducedMotion();
  const sound = useGameAudio();
  const playCue = (event: SoundEvent) => { void sound.play(event, config.audio).catch(() => {}); };
  const reader: ResultReader = { supported: sound.canSpeak, reading: sound.reading, message: sound.speechMessage,
    speak: text => sound.speak(text, config.speech), stop: sound.stopSpeech };
  const theme = draft?.theme ?? config.theme;
  const { layer, burst, burstAt } = useHearts(theme.hearts, reduced);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.mode;
    root.style.setProperty('--custom-bg', theme.custom.background);
    root.style.setProperty('--custom-accent', theme.custom.accent);
    root.style.setProperty('--custom-text', theme.custom.text);
    const browserColor = theme.mode === 'gold' ? '#100E0D' : theme.mode === 'custom' ? theme.custom.background : '#43010E';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', browserColor);
  }, [theme]);
  function onInteraction(event: MouseEvent<HTMLDivElement>) {
    const target = (event.target as Element).closest('button:not(:disabled), summary, label, input[type="checkbox"]');
    if (!target) return;
    if (!target.matches('label, [data-quiet]')) playCue('button');
    if (event.detail) burst(event.clientX, event.clientY, 5);
    else burstAt(target, 5);
  }
  const activePool=config.pools.find(p=>p.id===selectedPool);
  const standalonePenaltyPools = activePool ? availablePenaltyPools(config, activePool.id) : [];
  const boardPenaltyPools = encounter && board ? availablePenaltyPools(board.config, encounter.pool.id) : [];
  const standaloneIsPenalty = Boolean(activePool && isPenaltyPool(config, activePool.id));
  const encounterIsPenalty = Boolean(encounter && board && isPenaltyPool(board.config, encounter.pool.id));
  const busy=boardPhase!=='idle'||Object.values(draws).some(s=>drawInProgress(s.draw)||drawInProgress(s.penalty));
  const isBoard=screen==='board'||screen==='board-setup';
  const title=screen==='home'?'选择玩法':screen==='pools'?'选择卡池':screen==='draw'?activePool?.name??'随机抽卡':screen==='board-setup'?'选择旅程':'飞行棋';
  useEffect(()=>{try{localStorage.setItem(HISTORY_KEY,JSON.stringify(history));}catch{setNotice('浏览器无法保存近期记录，本次去重仅在当前页面有效。');}},[history]);
  function pick(pool:Pool){const option=draw(pool,historyRef.current[pool.id]||[]);if(!option)return null;const updated={...historyRef.current,[pool.id]:[option.id,...(historyRef.current[pool.id]||[]).filter(id=>id!==option.id)].slice(0,3)};historyRef.current=updated;setHistory(updated);return option;}
  async function reveal(stages: DrawStage[], update: (state: DrawState) => void, penaltyTrigger?: string, resultCue: 'reveal'|'penalty' = 'reveal') {
    sound.stopSpeech();
    playCue('shuffle');
    const completed: DrawStage[] = [];
    for (const [index, stage] of stages.entries()) {
      update({ phase: 'shuffling', stage, completed: [...completed] });
      if (!await wait(reduced ? 0 : index === 0 ? 920 : 650)) return false;
      update({ phase: 'revealing', stage, completed: [...completed] });
      requestAnimationFrame(() => burstAt(document.querySelector('.status-revealing > .reel-window'), 8));
      if (!await wait(reduced ? 0 : 540)) return false;
      if (index === stages.length - 1) update({ phase: 'revealed', stage, completed: [...completed] });
      completed.push(stage);
    }
    playCue(resultCue);
    if (config.speech.autoRead) sound.speak(spokenDraw(stages, penaltyTrigger), config.speech);
    return true;
  }
  async function drawPool(pool: Pool) {
    if (drawing.current) return;
    const option = pick(pool);
    if (!option) { setNotice(`「${pool.name}」没有启用且权重大于 0 的选项。`); return; }
    drawing.current = true;
    setNotice('');
    const isPenalty = isPenaltyPool(config, pool.id);
    const penaltyTrigger = !isPenalty && option.penaltyTrigger ? renderRoleNames(option.penaltyTrigger, config.roles) : undefined;
    await reveal(drawStages(pool, option, config.roles), draw => setDraws(previous => ({ ...previous, [pool.id]: { draw, penaltyTrigger } })),
      penaltyTrigger, isPenalty ? 'penalty' : 'reveal');
    drawing.current = false;
  }
  async function drawPenalty(pools: ReturnType<typeof availablePenaltyPools>, update: (state: PenaltyDraw) => void) {
    if (drawing.current) return null;
    const selected = weightedPick(pools);
    if (!selected) return null;
    const { pool } = selected;
    const option = pick(pool);
    if (!option) return null;
    drawing.current = true;
    const stages = drawStages(pool, option, config.roles);
    const completed = await reveal(stages, state => update({ ...state, poolName: pool.name }), undefined, 'penalty');
    drawing.current = false;
    return completed ? `${pool.name} · ${describeDraw(stages)}` : null;
  }
  function drawStandalonePenalty(poolId: string) {
    const result = draws[poolId];
    if (result?.draw.phase !== 'revealed' || result.penalty) return;
    void drawPenalty(standalonePenaltyPools, penalty => setDraws(previous => ({ ...previous, [poolId]: { ...previous[poolId], penalty } })));
  }
  async function drawEncounterPenalty() {
    if (encounter?.draw.phase !== 'revealed' || encounter.penalty) return;
    const result = await drawPenalty(boardPenaltyPools, penalty => setEncounter(previous => previous && { ...previous, penalty }));
    if (result) setBoard(previous => previous && { ...previous, log: [`${previous.log[0]} · 惩罚：${result}`, ...previous.log.slice(1)] });
  }
  function back(){if(busy)return;sound.stopSpeech();setNotice('');setScreen(screen==='draw'?'pools':screen==='board'?'board-setup':'home');}
  function openSettings(){sound.stopSpeech();setSettingsTab(isBoard?'board':'cards');setNotice('');setDraft(structuredClone(config));}
  function closeSettings(){sound.stopSpeech();setDraft(null);}
  function loadPreset(){sound.stopSpeech();setDraft(defaults());setNotice('内置预设已载入，点「保存配置」生效。');}
  function save(){if(!draft)return;try{
    const valid=validateConfig(draft);localStorage.setItem(CONFIG_KEY,JSON.stringify(valid));setConfig(valid);
    setBoard(b=>b?{...b,config:{...b.config,board:{...b.config.board,showLabels:valid.board.showLabels}}}:b);
    closeSettings();setDraws({});if(screen==='draw'&&!valid.pools.some(p=>p.id===selectedPool))setScreen('pools');setNotice('配置已保存。');
  }catch(e){setNotice(e instanceof DOMException&&e.name==='QuotaExceededError'?'浏览器空间不足，请缩小或减少图标图片。':e instanceof Error?e.message:'保存失败。');}}
  function downloadConfig(value:Config,filename:string){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function importConfig(file?:File){if(!file)return;try{if(file.size>6_000_000)throw Error('文件请控制在 6 MB 以内。');setDraft(validateConfig(JSON.parse(await file.text())));setNotice('配置已载入；检查后保存生效。');}catch(e){setNotice(`导入失败：${e instanceof Error?e.message:'文件格式无效'}`);}}
  function startBoard(length:number){try{setBoard(newBoard(length,config));setBoardPhase('idle');setScreen('board');setNotice('');}catch(e){setNotice(e instanceof Error?e.message:'无法生成棋盘。');}}
  function finishTurn(message:string,detail:string,position:number,dice:number,turns:number,event:string|null=null){
    const log=`第 ${turns} 回合 · 掷出 ${dice} 点，抵达第 ${position+1} 格。 ${detail}`;
    setBoard(b=>b?{...b,position,dice,turns,message,event,log:[log,...b.log].slice(0,20)}:b);
  }
  async function roll(){
    if(!board||rolling.current||encounter||board.position===board.length-1)return;
    rolling.current=true;setNotice('');sound.stopSpeech();setBoardPhase('paused');
    await Promise.race([sound.play('dice',config.audio,false,250).catch(()=>{}), wait(250)]);
    const dice=Math.floor(Math.random()*6)+1,plan=planMove(board,dice),turns=board.turns+1;
    // Set the selected face while it is already tumbling; stopping never corrects the result face.
    setBoardPhase('rolling');setBoard(b=>b?{...b,dice,event:null,message:'掷骰子'}:b);
    if(!await wait(reduced?0:DICE_ROLL_MS))return;
    burstAt(document.querySelector('.dice-stage'), 5);
    setBoardPhase('paused');setBoard(b=>b?{...b,turns,message:`前进 ${plan.dicePath.length} 步`}:b);
    if(!await wait(reduced?0:DICE_PAUSE_MS))return;
    const opensCard=typeof plan.cell==='object'&&(plan.cell.type==='pool'||plan.cell.type==='chance');
    const walk=(path:number[],message:string,skipFinalRest=false)=>animateWalk(path,wait,position=>{setBoardPhase('moving');setBoard(b=>b?{...b,position,message}:b);},()=>{playCue('step');setBoardPhase('resting');},reduced,!skipFinalRest);
    if(!await walk(plan.dicePath,`前进 ${plan.dicePath.length} 步`,!plan.bonus&&opensCard))return;
    let detail='';
    if(plan.bonus){const {type,amount,path}=plan.bonus;detail=`${cellLabels[type]} ${amount} 步。`;setBoardPhase('paused');setBoard(b=>b?{...b,message:`${cellLabels[type]} ${amount} 步`}:b);if(!await wait(reduced?0:BONUS_PAUSE_MS))return;if(!await walk(path,`${cellLabels[type]} ${amount} 步`,opensCard))return;}
    setBoardPhase('landing');
    if(typeof plan.cell==='object'&&(plan.cell.type==='pool'||plan.cell.type==='chance')){
      const viaChance=plan.cell.type==='chance',poolId=plan.cell.type==='pool'?plan.cell.poolId:weightedPick(boardPoolRules(board.config))?.poolId;
      const pool=board.config.pools.find(p=>p.id===poolId),option=pool?pick(pool):null;
      if(pool&&option){
        const stages = drawStages(pool, option, config.roles);
        const result = describeDraw(stages);
        const isPenalty = isPenaltyPool(board.config, pool.id);
        const penaltyTrigger = !isPenalty && option.penaltyTrigger ? renderRoleNames(option.penaltyTrigger, config.roles) : undefined;
        setBoard(b=>b?{...b,message:pool.name}:b);
        setEncounter({pool,viaChance,penaltyTrigger,draw:{phase:'shuffling',stage:stages[0],completed:[]}});setBoardPhase('drawing');
        if(!await reveal(stages,state=>setEncounter(e=>e?{...e,draw:state}:e),penaltyTrigger,isPenalty?'penalty':'reveal'))return;
        finishTurn(pool.name,`${detail}${viaChance?'机会 · ':''}${pool.name}：${result}`,plan.position,dice,turns,result);
        setBoardPhase('encounter');return;
      }
      finishTurn('没有可用选项',`${detail}当前卡池没有可抽选项。`,plan.position,dice,turns);
    }else if(plan.cell==='finish')finishTurn('抵达终点',`${detail}旅程完成。`,plan.position,dice,turns);
    else if(plan.cell==='start')finishTurn('回到起点',`${detail}回到起点。`,plan.position,dice,turns);
    else finishTurn(`${cellLabels[plan.cell.type]}格`,`${detail}本回合不再连续触发移动。`,plan.position,dice,turns);
    setBoardPhase('idle');rolling.current=false;
  }
  function closeEncounter(){if(encounter?.draw.phase!=='revealed'||drawing.current||drawInProgress(encounter.penalty))return;sound.stopSpeech();setEncounter(null);setBoardPhase('idle');rolling.current=false;requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.board-controls>.gold-button')?.focus());}
  return <div className="app mobile-app" onClickCapture={onInteraction}>
    <div className="heart-layer" ref={layer} aria-hidden="true"/>
    <div className="page-shell" inert={Boolean(draft)||Boolean(encounter)}>
      <header className="page-header">{screen!=='home'?<button className="back-button" disabled={busy} onClick={back}>返回</button>:<span className="header-spacer"/>}<h1>{title}</h1><button className="settings-button" disabled={busy} onClick={openSettings} aria-label={isBoard?'棋盘设置':'卡池设置'}>设置</button></header>
      <main className={`app-main screen-${screen}`}>
        {notice&&<div className="notice" role="status"><span>{notice}</span><button aria-label="关闭提示" onClick={()=>setNotice('')}>×</button></div>}
        {screen==='home'&&<section className="mode-choices screen-enter" aria-label="选择玩法"><button className="mode-choice" onClick={()=>setScreen('pools')}><Icon value="ph:cards"/><strong>随机抽卡</strong><span>选择卡池，揭晓一张卡片</span></button><button className="mode-choice" onClick={()=>setScreen('board-setup')}><Icon value="ph:plane"/><strong>飞行棋</strong><span>掷骰前进，遇见随机卡片</span></button></section>}
        {screen==='pools'&&<section className="pool-choices" aria-label="选择卡池">{config.pools.map((pool,i)=><button key={pool.id} className="pool-choice" style={{'--entry-delay':`${i*75}ms`} as CSSProperties} onClick={()=>{setSelectedPool(pool.id);setNotice('');setScreen('draw');}}><Icon value={config.board.pools.find(r=>r.poolId===pool.id)?.icon??'ph:cards'}/><div><strong>{pool.name}</strong><span>{pool.options.filter(o=>o.enabled&&o.weight>0).length} 个可抽选项{!hasOptions(pool)?' · 请先设置':''}</span></div></button>)}</section>}
        {screen==='draw'&&activePool&&<section className="single-draw screen-enter" key={activePool.id}><DrawCard pool={activePool} index={config.pools.indexOf(activePool)} state={draws[activePool.id]} reader={reader} isPenaltyPool={standaloneIsPenalty} onDraw={()=>void drawPool(activePool)} onPenalty={standalonePenaltyPools.length > 0 ? ()=>drawStandalonePenalty(activePool.id) : undefined}/><p className="draw-note">{isChallengePool(activePool.id) || standaloneIsPenalty ? '先约定玩法与边界。跳过或停止随时有效。' : '智能去重已开启'}</p></section>}
        {screen==='board-setup'&&<section className="board-setup screen-enter" aria-label="选择棋盘长度">{board&&<button className="resume-game outline" onClick={()=>setScreen('board')}>继续当前旅程 · 第 {board.position+1} 格</button>}<div className="length-choices">{[[20,'短途'],[35,'中途'],[50,'长途']].map(([length,name],i)=><button className="length-choice" key={length} style={{'--entry-delay':`${i*90}ms`} as CSSProperties} onClick={()=>startBoard(Number(length))}><strong>{name}</strong><span>{length} 格</span></button>)}</div></section>}
        {screen==='board'&&board&&<BoardView board={board} phase={boardPhase} onRoll={()=>void roll()} onNew={()=>setScreen('board-setup')}/>}
      </main>
    </div>
    {draft&&<ConfigEditor draft={draft} setDraft={setDraft} tab={settingsTab} setTab={tab=>{sound.stopSpeech();setSettingsTab(tab);}} onSave={save} onClose={closeSettings} onImport={importConfig} onExport={()=>downloadConfig(config,'夜航-配置.json')} onTemplate={()=>downloadConfig(defaults(),'夜航-配置模板.json')} onLoadPreset={loadPreset} onClearHistory={()=>{historyRef.current={};setHistory({});setNotice('近期抽取记录已清除。');}} notice={notice} sound={sound}/>}
    {encounter&&<EncounterDialog encounter={encounter} onClose={closeEncounter} onPenalty={boardPenaltyPools.length > 0 ? ()=>void drawEncounterPenalty() : undefined} isPenaltyPool={encounterIsPenalty} reader={reader}/>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
