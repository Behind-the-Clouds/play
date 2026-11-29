import { useEffect, useRef, useState, useId } from 'react';
import { isImageIcon } from './engine';
import { builtinIcon, iconCatalog, iconGroups } from './iconData';
import { iconComponents } from './iconComponents';

export function Icon({value, className=''}: {value:string;className?:string}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[value]);
  const entry=builtinIcon(value), Vector=iconComponents[value];
  if(entry&&Vector)return <Vector className={`library-icon ${className}`} color={entry.color} weight="duotone" size="1em" aria-hidden="true"/>;
  return isImageIcon(value)&&!failed ? <img className={`custom-icon ${className}`} src={value} alt="" onError={()=>setFailed(true)}/> : <span className={className} aria-hidden="true">{failed?'◇':value}</span>;
}
const emoji=[['💬','聊天'],['🎵','音乐'],['☕','咖啡'],['🥂','庆祝'],['🎁','礼物'],['🏆','奖杯'],['❤️','爱心'],['🔥','火焰'],['🌿','自然'],['🌙','月亮'],['🎲','骰子'],['🃏','卡牌'],['🦋','蝴蝶'],['🐈','猫咪'],['🗝️','钥匙'],['🛡️','盾牌'],['📚','书本'],['🧘','放松'],['💎','宝石'],['🌈','彩虹'],['🚀','出发'],['🏁','终点'],['👑','皇冠'],['🫶','关怀']];
type Source = 'phosphor' | 'emoji' | 'custom';
const emojiName=(value:string)=>emoji.find(([symbol])=>symbol===value)?.[1];
export function IconField({label,value,onChange}: {label:string;value:string;onChange:(value:string)=>void}) {
  const file=useRef<HTMLInputElement>(null),id=useId();
  const [error,setError]=useState('');
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState('全部');
  const [source,setSource]=useState<Source>('phosphor');
  const chosen=builtinIcon(value),isEmoji=Boolean(emojiName(value))||/\p{Extended_Pictographic}/u.test(value);
  const selectedSource=chosen?'Phosphor 图标':isImageIcon(value)?'自定义图片':isEmoji?'Emoji':'自定义符号';
  const selectedName=chosen?.name??(isImageIcon(value)?'已上传图片':emojiName(value)??value);
  const matches=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase());
  const icons=iconCatalog.filter(icon=>(category==='全部'||category===icon.category)&&matches(`${icon.name} ${icon.keywords} ${icon.value}`));
  const emojis=emoji.filter(([symbol,name])=>matches(`${symbol} ${name}`));
  const choose=(next:string)=>{onChange(next);setOpen(false);setError('');};
  function selectSource(next:Source){setSource(next);setQuery('');}
  function toggle(){if(!open){setSource(chosen?'phosphor':isEmoji?'emoji':'custom');setQuery('');}setOpen(!open);}
  async function upload(f?:File) {
    if(!f)return;
    try {
      if (!['image/png','image/jpeg','image/webp'].includes(f.type)) throw new Error('请选择 PNG、JPEG 或 WebP 图片。');
      if (f.size>100*1024) throw new Error('图标图片请控制在 100 KB 以内。');
      const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('图片读取失败。'));reader.readAsDataURL(f);});
      const image=new Image();image.src=data;await image.decode();
      if(image.width>4096||image.height>4096)throw new Error('图片尺寸请控制在 4096 × 4096 以内。');
      choose(data);
    }catch(e){setError(e instanceof Error?e.message:'无法使用这张图片。');}
    if(file.current)file.current.value='';
  }
  return <div className="icon-field"><div className="icon-choice-summary"><span className="icon-preview"><Icon value={value}/></span><div><strong>{selectedName||'尚未选择'}</strong><small>{selectedSource}</small></div><button type="button" className="outline" aria-expanded={open} aria-label={`${label}选择图标`} onClick={toggle}>{open?'收起':'选择图标'}</button></div>
    <input type="file" accept="image/png,image/jpeg,image/webp" ref={file} hidden onChange={e=>void upload(e.target.files?.[0])}/>
    {open&&<div className="icon-library" role="group" aria-label={`${label}图标选择器`}>
      <div className="icon-source-tabs" role="tablist" aria-label={`${label}图标来源`}>{([['phosphor','Phosphor'],['emoji','Emoji'],['custom','自定义']] as const).map(([key,name])=><button type="button" key={key} id={`${id}-${key}`} role="tab" aria-selected={source===key} aria-controls={`${id}-panel`} onClick={()=>selectSource(key)}>{name}</button>)}</div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${source}`}>
        {source==='custom'?<div className="custom-icon-panel"><label>文字或符号<input aria-label={`${label}自定义符号`} value={chosen||isImageIcon(value)?'':value} maxLength={32} placeholder="输入文字、符号或自己的 Emoji" onChange={e=>onChange(e.target.value)}/></label><button type="button" className="outline" aria-label={`上传${label}图标`} onClick={()=>file.current?.click()}>上传图片</button><p className="field-hint">PNG / JPEG / WebP，单张最多 100 KB。</p></div>:<>
          <div className="library-head"><input type="search" aria-label={`${label}搜索${source==='phosphor'?'Phosphor':'Emoji'}`} placeholder={source==='phosphor'?'搜索图标：音乐、休息、奖励…':'搜索 Emoji：咖啡、礼物…'} value={query} onChange={e=>setQuery(e.target.value)}/></div>
          {source==='phosphor'&&<div className="library-categories" role="group" aria-label="Phosphor 内容分类">{['全部',...iconGroups].map(group=><button type="button" key={group} aria-pressed={category===group} className={category===group?'selected':''} onClick={()=>setCategory(group)}>{group}</button>)}</div>}
          <div className="library-grid">{source==='phosphor'?icons.map(icon=><button type="button" key={icon.value} className={value===icon.value?'selected':''} aria-label={`${label}使用${icon.name}图标`} title={`${icon.name} · ${icon.keywords}`} onClick={()=>choose(icon.value)}><Icon value={icon.value}/><span>{icon.name}</span></button>):emojis.map(([symbol,name])=><button type="button" key={symbol} className={value===symbol?'selected':''} aria-label={`${label}使用${name}Emoji`} onClick={()=>choose(symbol)}><span className="emoji-option">{symbol}</span><span>{name}</span></button>)}</div>
          {!(source==='phosphor'?icons.length:emojis.length)&&<p className="field-hint">没有匹配结果，请换个关键词。</p>}
          <p className="library-credit">{source==='phosphor'?'54 个 Phosphor 双色 SVG 图标 · 内置于网页':'24 个彩色 Emoji · 外观随系统而异'}</p>
        </>}
      </div>
    </div>}
    {error&&<span className="field-error" role="status">{error}</span>}
  </div>;
}
