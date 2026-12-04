import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {CalendarDays,ChevronLeft,ChevronRight,X} from 'lucide-react';
import './date-range-filter.css';

export type DateRange={start:string;end:string;period:'all'|'3d'|'7d'|'30d'|'custom'};
export const localDate=()=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function presetRange(period:DateRange['period'],reference:string):DateRange {
 if(period==='all')return {period,start:'',end:''};
 const d=new Date(`${reference}T00:00:00Z`);d.setUTCDate(d.getUTCDate()-Number.parseInt(period)+1);
 return {period,start:d.toISOString().slice(0,10),end:reference};
}
const valid=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(`${d}T00:00:00Z`).toISOString().slice(0,10)===d;
export default function DateRangeFilter({start,end,referenceDate=localDate(),onChange}:{start:string;end:string;referenceDate?:string;onChange:(range:DateRange)=>void}){
 const [open,setOpen]=useState(false),[active,setActive]=useState<'start'|'end'>('start'),[draft,setDraft]=useState<DateRange>({start,end,period:'all'}),[month,setMonth]=useState(referenceDate.slice(0,7)),[error,setError]=useState('');
 const ref=useRef<HTMLDivElement>(null),titleId=useId();
 useEffect(()=>{
  if(!open)return;
  const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  ref.current?.querySelector<HTMLElement>('[data-date-close]')?.focus();
  const keys=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();setOpen(false)}if(e.key==='Tab'){const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),[tabindex="0"]')||[]);const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}};
  window.addEventListener('keydown',keys);return()=>{document.body.style.overflow=overflow;window.removeEventListener('keydown',keys);previous?.focus()};
 },[open]);
 const show=(which:'start'|'end')=>{const period=!start&&!end?'all':(['3d','7d','30d'] as const).find(p=>{const r=presetRange(p,referenceDate);return r.start===start&&r.end===end})||'custom';setDraft({start,end,period});setActive(which);setMonth((which==='start'?start||end:end||start||referenceDate).slice(0,7)||referenceDate.slice(0,7));setError('');setOpen(true)};
 const choose=(date:string)=>{setDraft(current=>({...current,[active]:date,period:'custom'}));if(active==='start')setActive('end');setError('')};
 const move=(delta:number)=>{const d=new Date(`${month}-01T00:00:00Z`);d.setUTCMonth(d.getUTCMonth()+delta);setMonth(d.toISOString().slice(0,7))};
 const first=new Date(`${month}-01T00:00:00Z`),offset=(first.getUTCDay()+6)%7,days=new Date(first.getUTCFullYear(),first.getUTCMonth()+1,0).getDate();
 const apply=()=>{if(draft.period!=='all'&&(!valid(draft.start)||!valid(draft.end))){setError('请选择完整的开始日期和结束日期。');return}if(draft.start&&draft.end&&draft.start>draft.end){setError('开始日期不能晚于结束日期。');return}onChange(draft);setOpen(false)};
 return <>
  <button type="button" className="dr-trigger" aria-label="开始日期" aria-haspopup="dialog" aria-expanded={open} data-testid="date-start" onClick={()=>show('start')}><CalendarDays size={17}/><span><small>开始日期</small><strong>{start||'全部'}</strong></span></button>
  <button type="button" className="dr-trigger" aria-label="结束日期" aria-haspopup="dialog" aria-expanded={open} data-testid="date-end" onClick={()=>show('end')}><CalendarDays size={17}/><span><small>结束日期</small><strong>{end||'全部'}</strong></span></button>
  {open&&createPortal(<div className="dr-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}}><div className="dr-dialog" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}>
   <div className="dr-heading"><h2 id={titleId}>选择日期范围</h2><button type="button" data-date-close aria-label="关闭日期弹窗" onClick={()=>setOpen(false)}><X size={20}/></button></div>
   <div className="dr-shortcuts" role="group" aria-label="快捷日期范围">{(['3d','7d','30d','all'] as const).map((period,i)=><button type="button" key={period} data-testid={`date-shortcut-${period}`} aria-pressed={draft.period===period} onClick={()=>{const next=presetRange(period,referenceDate);setDraft(next);setMonth((next.end||referenceDate).slice(0,7));setError('')}}>{['近3天','近7天','近30天','全部'][i]}</button>)}</div>
   <div className="dr-inputs">{(['start','end'] as const).map((key,i)=><label className={active===key?'active':''} key={key}>{i?'结束日期':'开始日期'}<input type="date" aria-label={`弹窗${i?'结束':'开始'}日期`} value={draft[key]} onFocus={()=>setActive(key)} onChange={e=>{const value=e.target.value;setDraft(current=>({...current,[key]:value,period:'custom'}));if(valid(value))setMonth(value.slice(0,7));setError('')}}/></label>)}</div>
   <div className="dr-month"><button type="button" aria-label="上个月" onClick={()=>move(-1)}><ChevronLeft size={18}/></button><input type="month" aria-label="日历月份" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value)}}/><button type="button" aria-label="下个月" onClick={()=>move(1)}><ChevronRight size={18}/></button></div>
   <div className="dr-calendar" role="group" aria-label={`选择${active==='start'?'开始':'结束'}日期`}>{['一','二','三','四','五','六','日'].map(day=><span className="dr-weekday" key={day}>{day}</span>)}{Array.from({length:offset},(_,i)=><span key={`blank-${i}`}/>)}{Array.from({length:days},(_,i)=>{const date=`${month}-${String(i+1).padStart(2,'0')}`,selected=date===draft.start||date===draft.end;return <button type="button" key={date} aria-label={date} aria-pressed={selected} className={selected?'selected':draft.start&&draft.end&&date>draft.start&&date<draft.end?'in-range':''} onClick={()=>choose(date)}>{i+1}</button>})}</div>
   <p className="dr-note">快捷范围以 {referenceDate} 为基准，包含当天。当前选择：{draft.period==='all'?'全部日期':`${draft.start||'未选择'} 至 ${draft.end||'未选择'}`}。</p>
   {error&&<p className="dr-error" role="alert">{error}</p>}
   <div className="dr-footer"><button type="button" onClick={()=>setOpen(false)}>取消</button><button type="button" className="dr-confirm" data-testid="date-apply" onClick={apply}>确定</button></div>
  </div></div>,document.body)}
 </>;
}
