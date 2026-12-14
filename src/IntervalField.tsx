import {calendarMonths} from '../shared/calendar';
import {useState} from 'react';
import {intervalRules,type IntervalKey} from '../shared/intervals';

type Props = {
 name:IntervalKey; value:number; onChange:(value:number,months?:number)=>void; months?:number;
 title:string; help:string; minimum?:number; maximum?:number; L:(ko:string,en:string)=>string;
};
export function IntervalField({name,value,onChange,title,help,minimum,maximum,L,months=0}:Props) {
 const rule=intervalRules[name], min=Math.max(rule.min,minimum||rule.min), max=Math.min(rule.max,maximum||rule.max);
 const recurring=name==='reflection_days'||name==='checkin_days';
 const [custom,setCustom]=useState(!rule.presets.includes(value)||(recurring&&!!calendarMonths[value]&&!months));
 const invalid=!Number.isInteger(value)||value<min||value>max;
 const label=(days:number)=>{
  const periods:Record<number,[string,string]>={1:['매일','Daily'],7:['매주','Weekly'],14:['2주마다','Every 2 weeks'],30:['매월','Monthly'],60:['2개월마다','Every 2 months'],90:['3개월마다','Every 3 months'],180:['6개월마다','Every 6 months'],365:['매년','Yearly'],730:['2년마다','Every 2 years']};
  const durations:Record<number,[string,string]>={7:['1주','1 week'],14:['2주','2 weeks'],};
  const pair=(recurring?periods:durations)[days];
  return pair?L(...pair):L(`${days}일`,`${days} days`);
 };
 const hintId=`${name}-hint`;
 return <div className="setting-row interval-row">
  <label htmlFor={name}><strong>{title}</strong><small>{help}</small></label>
  <div className="interval-control">
   <select id={name} value={custom?'custom':String(value)} aria-describedby={hintId} onChange={e=>{
    const next=e.target.value;
    setCustom(next==='custom');
    if(next!=='custom')onChange(Number(next),recurring?calendarMonths[Number(next)]||0:0);
    else onChange(value,0);
   }}>
    {rule.presets.filter(days=>days>=min&&days<=max).map(days=><option key={days} value={days} disabled={days<min}>{label(days)}</option>)}
    <option value="custom">{L('직접 설정','Custom')}</option>
   </select>
   {custom&&<div className="number-input"><input type="number" required step={1} min={min} max={max}
    aria-label={L(`${title} 직접 설정`,`${title}, custom days`)} aria-describedby={hintId} aria-invalid={invalid}
    value={Number.isNaN(value)?'':value} onChange={e=>onChange(e.target.valueAsNumber,0)}/><span>{L('일','days')}</span></div>}
   <small id={hintId} className={invalid?'danger':''}>
    {custom||invalid?L(`${min}–${max}일 · 정수`,`${min}–${max} days · whole numbers`):months?L('달력 기준 · 없는 날짜는 말일','Calendar schedule · last day if date is missing'):recurring?L(`${value}일 간격으로 반복`, `Repeats every ${value} ${value===1?'day':'days'}`):L(`${value}일 동안 대기`, `Waits ${value} days`)}
   </small>
  </div>
 </div>;
}
