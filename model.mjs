export const DAY=86400000;
const tz="Asia/Tokyo";
const dateFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"});
const clockFmt=new Intl.DateTimeFormat("ja-JP",{timeZone:tz,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export const day=(n=Date.now())=>dateFmt.format(new Date(n));
export const clock=n=>clockFmt.format(new Date(n));
export const midnight=n=>Date.parse(day(n)+"T00:00:00+09:00");
export const mins=n=>n>=60?(Math.round(n/6)/10)+"h":n+"分";
export function estimate(t){const match=(t.notes+" "+t.title).match(/(?:目安\s*[:：]?\s*|[（(【\[])(\d{1,3})\s*分/);return match?Number(match[1]):null}
export function nextEvent(events,now){return events.filter(e=>!e.allDay&&e.end>now).sort((a,b)=>a.start-b.start||a.end-b.end)[0]}
export function dueTasks(tasks,now){return tasks.filter(t=>!t.completed&&(!t.due||t.due<=day(now))).sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999")||a.title.localeCompare(b.title,"ja"))}
export function suggestion(tasks,minutes,now){return dueTasks(tasks,now).find(t=>{let n=estimate(t);return n>0&&n<=minutes})}
export const groups=["制作・作業","打ち合わせ","その他"];
export function scheduleAllocation(events,now){
 const start=midnight(now),end=start+DAY;
 const spans=events.filter(e=>!e.allDay&&e.busy!==false&&e.start<end&&e.end>start).map(e=>({a:Math.max(start,e.start),b:Math.min(end,e.end),type:e.meet||/打[ち合]?ち?合|会議|商談|面談|定例|zoom|meeting|mtg/i.test(e.title)?1:/制作|作業|編集|デザイン|執筆|開発|work|集中/i.test(e.title)?0:2}));
 const edges=[...new Set(spans.flatMap(s=>[s.a,s.b]))].sort((a,b)=>a-b),out=[0,0,0];for(let i=1;i<edges.length;i++){const active=spans.filter(s=>s.a<=edges[i-1]&&s.b>=edges[i]);if(active.length){const priority=[1,0,2].find(t=>active.some(s=>s.type===t));out[priority]+=(edges[i]-edges[i-1])/60000}}return out.map(Math.round)
}
export function weekly(tasks,now){return Array.from({length:7},(_,i)=>{const d=day(now-(6-i)*DAY);return {date:d,n:tasks.filter(t=>t.completed&&day(t.completed)===d).length}})}
