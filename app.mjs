import {ownerSetup,siteConfig} from "./config.mjs";
import {DAY,day,clock,midnight,mins,estimate,nextEvent,dueTasks,suggestion,groups,scheduleAllocation,weekly} from "./model.mjs";
import {demoData,saveDemoTasks} from "./demo.mjs";
import * as G from "./google.mjs?v=4";import {memoPanel,recording,release} from "./memos.mjs";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeLink=(url,label)=>{try{let u=new URL(url);if(u.protocol!=="https:")return "";return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>'}catch{return ""}};
const paths={calendar:"M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5",check:"M4 12l5 5L20 6",plus:"M12 4v16 M4 12h16",mic:"M9 6a3 3 0 016 0v6a3 3 0 01-6 0z M5 11v1a7 7 0 0014 0v-1 M12 19v3 M8 22h8",folder:"M3 7V5h7l2 3h9v12H3z"};document.querySelectorAll("[data-icon]").forEach(i=>i.innerHTML='<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[i.dataset.icon]+'"/></svg>');
const empty=()=>({events:[],tasks:[],lists:[]});let mode=(localStorage.getItem("desk-mode") || (localStorage.getItem("desk-client")?"google":"local"));
function localData(){try{return {events:[],tasks:JSON.parse(localStorage.getItem("desk-tasks")||"[]"),lists:[{id:"local",title:"この端末"}]}}catch{return empty()}}
let personalMode=mode;
const demoPreference=localStorage.getItem("desk-show-demo");
if(demoPreference==="on" || (demoPreference===null && mode==="local" && !localData().tasks.length))mode="demo";
const initialData=m=>m==="demo"?demoData():m==="local"?localData():empty();
let data=initialData(mode),version=0,busy=false,writing=false,refreshed={},errors={},modal="",clientId=localStorage.getItem("desk-client")||"",googleReady=false,weatherAt=0,displayDay=day();
function changeMode(m){version++;mode=m;busy=false;
  localStorage.setItem("desk-show-demo",m==="demo"?"on":"off");
  if(m!=="demo"){personalMode=m;localStorage.setItem("desk-mode",m);if(m==="local")G.forget()}
  data=initialData(m);errors={};refreshed={};render()}
const stateMsg=s=>{$("feedback").textContent=s};const modalMsg=s=>{$("modalStatus").textContent=s};
function openModal(name,html){modal=name;$("dialogTitle").textContent=name;$("body").innerHTML=html;modalMsg("");if(!$("dialog").open)$("dialog").showModal()}
function closeModal(){if(recording()){modalMsg("録音を停止して保存してください。");return}if(writing){return}$("dialog").close()}
$("close").onclick=closeModal;$("dialog").oncancel=e=>{if(recording()||writing){e.preventDefault();if(recording())modalMsg("録音を停止して保存してください。")}};$("dialog").onclose=()=>{modal="";release()};
function travelKey(e){return "desk-travel-"+mode+"-"+e.id}
function travel(e){const v=localStorage.getItem(travelKey(e));return v==="off"?null:v!==null?Number(v):null}
function eventRow(e,now){const different=day(e.start)!==day(now);return (different?day(e.start).slice(5).replace("-","/")+" ":"")+(e.allDay?"終日":clock(e.start))}
function taskRows(list,all=false){if(!list.length)return '<p class="empty">'+(mode==="google"&&!refreshed.tasks?"接続後にタスクを表示します。":"対象のタスクはありません。")+"</p>";return list.map(t=>{const i=data.tasks.indexOf(t),n=estimate(t);return '<div class="item"><button class="tick" data-task="'+i+'" aria-label="'+esc(t.title+"を完了")+'" '+(writing||busy||Boolean(t.completed)||mode==="google"&&!G.signedIn()?"disabled":"")+'><span>'+(t.completed?"✓":"")+'</span></button><span class="taskname">'+esc(t.title)+'</span><small>'+esc([all?t.due:"",n?n+"分":""].filter(Boolean).join(" · "))+'</small>'+(t.completed?'':'<button class="task-focus smallbtn" data-task-focus="'+i+'" aria-label="'+esc(t.title+"に25分集中")+'">集中</button>')+'</div>'}).join("")}
function graph(now){const values=weekly(data.tasks,now),max=3*Math.ceil(Math.max(3,...values.map(x=>x.n))/3),points=values.map((x,i)=>[32+i*68,108-85*x.n/max]);const total=values.reduce((sum,item)=>sum+item.n,0);$("trendMetric").textContent=total+" 件";const path=points.map(p=>p.join(",")).join(" ");$("trend").innerHTML='<svg class="graphsvg" viewBox="0 0 466 139" role="img" aria-label="'+esc(values.map(x=>x.date+" "+x.n+"件").join("、"))+'"><defs><linearGradient id="wash" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#737674" stop-opacity=".55"/><stop offset="1" stop-color="#d7d9d6" stop-opacity=".1"/></linearGradient></defs>'+[0,1,2,3].map(i=>{const y=108-i*85/3;return '<line x1="32" x2="440" y1="'+y+'" y2="'+y+'" stroke="#555854" stroke-dasharray="3 4"/><text x="3" y="'+(y+4)+'">'+Math.round(max*i/3)+'</text>'}).join("")+'<polygon class="fill" points="32,108 '+path+' 440,108"/><polyline pathLength="1" points="'+path+'" stroke="#eeeFEB" stroke-width="2.3" fill="none"/>'+points.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="3.4" fill="#303230" stroke="#eeeFEB" stroke-width="2"/><text text-anchor="middle" x="'+x+'" y="132">'+values[i].date.slice(5).replace("-","/")+'</text>').join("")+"</svg>"}
const colors=["#eeeFEB","#a1a39e","#666a65"];
function allocation(now){const sums=scheduleAllocation(data.events,now),total=sums.reduce((a,b)=>a+b,0);let acc=0;const parts=sums.map((n,i)=>{const p=acc;acc+=total?n/total*100:0;return colors[i]+" "+p+"% "+acc+"%"});$("allocation").innerHTML='<div class="alloc"><div class="donut" style="background:'+(total?"conic-gradient("+parts.join(",")+")":colors[2])+'"><span>'+mins(total)+'</span></div><div class="legend">'+sums.map((n,i)=>'<div class="legendrow"><span class="dot" style="background:'+colors[i]+'"></span><b>'+groups[i]+"</b><span>"+mins(n)+"</span></div>").join("")+"</div></div>"}
function updateDial(event, departure, now) {
  const started = event && event.start <= now;
  const target = started ? event.end : departure ?? event?.start;
  const remaining = event ? Math.max(0, Math.ceil((target - now) / 60000)) : 0;
  $("dialLabel").textContent = !event ? "集中タイマー" : started ? "終了まで" : departure !== null ? "出発まで" : "開始まで";
  $("dialValue").textContent = event ? String(remaining) : "25:00";
  $("dialUnit").textContent = event ? "分" : "";
  $("orbit").dataset.minutes = String(event ? remaining : 25);
  document.querySelector(".day-ruler").style.setProperty("--now",((now-midnight(now))/DAY*100)+"%");
  $("orbit").dispatchEvent(new Event("countdownchange"));
}
function renderWeek(now) {
  const container=$("weekDates"), today=day(now);
  if(container.dataset.today===today)return;
  const weekDay=new Date(today+"T00:00:00Z").getUTCDay();
  const monday=midnight(now)-((weekDay+6)%7)*DAY;
  container.replaceChildren(...["月","火","水","木","金","土","日"].map((name,i)=>{
    const date=day(monday+i*DAY), tile=document.createElement("time"), number=document.createElement("b");
    tile.dateTime=date;tile.textContent=name;tile.setAttribute("aria-label",date+" "+name+"曜日");
    if(date===today)tile.setAttribute("aria-current","date");
    number.textContent=String(Number(date.slice(-2)));tile.append(number);return tile;
  }));
  container.dataset.today=today;
}
$("addFirstTask").onclick=()=>addTask();
function render(){const now=Date.now();$("clock").textContent=clock(now);$("date").textContent=new Date(now).toLocaleDateString("ja-JP",{month:"long",day:"numeric",weekday:"short",timeZone:"Asia/Tokyo"});$("sampleMode").textContent=mode==="demo"?"自分のデスクへ":"サンプルを見る";$("sampleMode").disabled=writing||busy;$("source").textContent=mode==="demo"?"サンプル案件":mode==="local"?"この端末のタスク":"Google · "+(busy?"更新中":!G.signedIn()?(clientId?"要接続":"未接続"):Object.keys(errors).length?"一部未更新":refreshed.tasks?"最終更新 "+clock(refreshed.tasks):"接続中");$("connect").textContent=G.signedIn()?"連携設定":"Google連携";$("sync").hidden=mode!=="google";$("sync").disabled=busy||writing;$("add").disabled=writing||busy;
 const e=nextEvent(data.events,now),trip=e?travel(e):null,depart=e&&trip!==null?e.start-(trip+15)*60000:null,minutes=e?Math.max(0,Math.floor(((depart??e.start)-now)/60000)):null,tip=e&&day(e.start)===day(now)?suggestion(data.tasks,minutes??0,now):null;
 const upcoming=nextEvent(data.events.filter(x=>x.start>now),now);
 const departure=upcoming && travel(upcoming)!==null ? upcoming.start-(travel(upcoming)+15)*60000 : null;
 const target=departure>now?departure:upcoming?.start;
 $("orbit").dataset.nextTarget=target||"";
 $("orbit").dataset.nextLabel=departure>now?"次の出発まで":"次の予定まで";
 $("orbit").dataset.completed=mode!=="google"||refreshed.tasks?String(weekly(data.tasks,now).at(-1).n):"";
 document.dispatchEvent(new Event("deskschedule"));
 renderWeek(now);
 $("weekDates").hidden=Boolean(e);
 $("addFirstTask").hidden=dueTasks(data.tasks,now).length>0 || (mode==="google"&&!refreshed.tasks);
 updateDial(e,depart,now);
 $("event").innerHTML=e?'<div class="event-name"><time>'+eventRow(e,now)+'</time><span class="event-title">'+esc(e.title)+'</span></div><div class="meta">'+esc(e.location||"場所の指定なし")+'</div><div class="event-foot"><span class="accent">'+(e.start<=now?"進行中":depart!==null?clock(depart)+" 出発"+(depart<=now?" · 出発時刻を過ぎました":""):"開始 "+clock(e.start))+'</span>'+safeLink(e.meet,"会議に参加")+(e.start>now?'<button class="smallbtn" data-travel="'+data.events.indexOf(e)+'">移動設定</button>':"")+'</div>'+(tip?'<div class="tip">今できること · '+esc(tip.title)+"（"+estimate(tip)+"分）</div>":""):'<p class="empty">'+(mode==="google"&&!refreshed.calendar?"Google連携後に予定を表示します。":mode==="local"?"Google連携で次の予定を表示できます。":"今日・明日の時間指定の予定はありません。")+"</p>";
 $("tasks").innerHTML=taskRows(dueTasks(data.tasks,now).slice(0,3));graph(now);allocation(now);
 const current=data.events.filter(x=>x.start<midnight(now)+DAY&&x.end>midnight(now));$("timeline").innerHTML=current.length?current.map(x=>'<button class="moment" data-event="'+data.events.indexOf(x)+'" aria-current="'+(x===e)+'"><time>'+eventRow(x,now)+'</time><span class="moment-title">'+esc(x.title)+"</span></button>").join(""):'<span class="meta">予定がありません</span>';
 if(mode==="google"){if(!refreshed.tasks){$("trendMetric").textContent="";$("trend").innerHTML='<p class="empty">タスクの取得後に表示します。</p>'}if(!refreshed.calendar){$("allocation").innerHTML='<p class="empty">予定の取得後に表示します。</p>';$("timeline").innerHTML='<span class="meta">予定を未取得</span>'}}
 if(modal==="タスク一覧")showTasks()
}
function showTasks(){const now=Date.now(),due=dueTasks(data.tasks,now),later=data.tasks.filter(t=>!t.completed&&t.due>day(now)),done=data.tasks.filter(t=>t.completed&&day(t.completed)===day(now));openModal("タスク一覧",[["今日・期限超過・期限なし",due],["今後",later],["本日完了",done]].map(([s,l])=>'<p class="task-group">'+s+" · "+l.length+'</p>'+taskRows(l,true)).join(""))}
async function sync(){if(mode!=="google")return;if(!G.signedIn()){settings();return}if(busy||writing)return;busy=true;const v=version;render();const start=midnight(Date.now());await Promise.all([["calendar",()=>G.readCalendar(start,start+2*DAY)],["tasks",G.readTasks]].map(async([key,fn])=>{try{const result=await fn();if(v!==version)return;if(key==="calendar")data.events=result;else Object.assign(data,result);refreshed[key]=Date.now();delete errors[key]}catch(err){if(v===version)errors[key]=(key==="calendar"?"予定":"タスク")+"："+err.message}}));if(v!==version)return;busy=false;stateMsg(Object.keys(errors).length?Object.values(errors).join(" / "):"同期済み · 今日と明日の予定 "+data.events.length+"件 ／ 未完了タスク "+data.tasks.filter(t=>!t.completed).length+"件");render()}
async function settings(){
  if(writing || $("dialog").open && modal==="Google連携")return;
  const configuredId=await siteConfig;
  if(document.documentElement.dataset.privacy==="on")return;
  if(!ownerSetup&&!configuredId&&!clientId){
    openModal("Google連携",'<p>Google連携は提供準備中です。この端末ではタスクの追加・完了と集中タイマーを使えます。</p><button id="useLocal" class="primaryaction">この端末で使う</button>');
    $("useLocal").onclick=()=>{changeMode("local");stateMsg("");closeModal()};return;
  }
  const params=new URLSearchParams(location.search);
  const validProject=id=>/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(id)||/^\d{6,20}$/.test(id);
  const suggested=params.get("project")||"";
  const project=validProject(suggested)?suggested:localStorage.getItem("desk-project")||"";
  const needsSetup=!clientId;
  const link=(path,label)=>'<a data-cloud="'+path+'" href="https://console.cloud.google.com/'+path+'" rel="noopener" target="_blank">'+label+' ↗</a>';
  openModal("Google連携",`
    <p class="setup-intro">4つのGoogleアカウント（メイン／iaorana／NIKKE／クリニック）の予定とタスクをまとめて表示します。下のボタンを押すたびに1アカウントずつ接続します。</p><p id="accountState" class="setup-intro"></p>
    <details id="setup" ${needsSetup?"open":""}><summary>初回のGoogle Cloud設定</summary>
    <ol class="setup-steps">
    <li><b>プロジェクトを作成</b><p>仕事用アカウントで「DAYTONE」を作成するか、使用するプロジェクトを選びます。</p>${link("projectcreate","プロジェクトを作成")}<label class="field">プロジェクトID（任意）<input id="projectId" spellcheck="false" autocapitalize="none" placeholder="例：work-desk-123456"></label><small>入力すると、下の設定リンクに反映します。</small></li>
    <li><b>2つのAPIを有効にする</b><p>それぞれの画面で同じプロジェクトを選び、「有効にする」を押します。</p><div class="inline-links">${link("apis/library/calendar-json.googleapis.com","Calendar API")}${link("apis/library/tasks.googleapis.com","Tasks API")}</div></li>
    <li><b>Googleの同意画面を設定</b><p>アプリ名を「DAYTONE」にし、連絡先を登録。個人Gmailなら「外部」を選び、テストユーザーに使用するメールアドレスを追加します。組織内だけで使うWorkspaceなら「内部」も選べます。</p>
    <div class="inline-links">${link("auth/branding","アプリ情報")}${link("auth/audience","対象・テストユーザー")}${link("auth/scopes","データアクセス")}</div>
    <small>使用するスコープ</small><code>https://www.googleapis.com/auth/calendar.readonly</code><code>https://www.googleapis.com/auth/tasks</code></li>
    <li><b>ウェブ用のクライアントIDを作成</b><p>種類は「ウェブ アプリケーション」。下のURLを「承認済みのJavaScript生成元」に登録します。</p><code id="origin"></code><button id="copyOrigin" class="smallbtn">URLをコピー</button> ${link("auth/clients","クライアント作成")}</li>
    </ol></details>
    <label class="field">ウェブ用 OAuth クライアントID<input id="cid" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="…apps.googleusercontent.com"></label>
    <button class="primaryaction" id="startGoogle">Googleアカウントを接続</button>
    <details><summary>端末に保存したタスク</summary><button class="secondary" id="local">この端末のタスクを開く</button></details>`);
  const dialogBody=$("body"), status=$("modalStatus"), projectInput=$("projectId"), button=$("startGoogle");
  {const el=$("accountState");if(el)el.textContent=G.accountsState().map(a=>(a.connected?"✓ ":"・")+a.label).join("　");const done=G.accountsState().filter(a=>a.connected).length;if(done>0&&done<4)button.textContent="次のアカウントを接続（"+done+"/4）";}
  const isCurrent=()=>modal==="Google連携"&&dialogBody.contains(button);
  $("origin").textContent=location.origin;
  $("copyOrigin").onclick=async()=>{
    try{await navigator.clipboard.writeText(location.origin);if(isCurrent())status.textContent="生成元URLをコピーしました。"}
    catch{if(isCurrent())status.textContent="表示されたURLを長押ししてコピーしてください。"}
  };
  projectInput.value=project;
  const updateLinks=()=>{
    const id=projectInput.value.trim(),valid=validProject(id);
    projectInput.setCustomValidity(id&&!valid?"Google CloudのプロジェクトIDを確認してください。":"");
    if(valid||!id)localStorage.setItem("desk-project",id);
    dialogBody.querySelectorAll("[data-cloud]").forEach(a=>{
      const url=new URL(a.dataset.cloud,"https://console.cloud.google.com/");
      if(valid&&a.dataset.cloud!=="projectcreate")url.searchParams.set("project",id);
      a.href=url.href;
    });
  };
  updateLinks();projectInput.oninput=updateLinks;
  $("cid").value=configuredId||clientId;
  if(!ownerSetup){$("setup").hidden=true;$("cid").closest("label").hidden=true}

  G.loadGoogle().then(()=>{googleReady=true}).catch(e=>{if(isCurrent())status.textContent=e.message});
  button.onclick=async()=>{
    const id=$("cid").value.trim();
    if(!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(id)){status.textContent="作成したクライアントIDを入力してください。";return}
    if(ownerSetup)localStorage.setItem("desk-client",id);clientId=id;
    if(!googleReady){
      try{await G.loadGoogle();googleReady=true;if(isCurrent())status.textContent="もう一度「Googleアカウントを接続」を押してください。"}
      catch(e){if(isCurrent())status.textContent=e.message}return;
    }
    button.disabled=true;status.textContent="Googleの許可画面で、カレンダーの参照とタスクの管理を許可してください。";
    $("local").disabled=true;$("close").disabled=true;
    const blockCancel=e=>e.preventDefault();$("dialog").addEventListener("cancel",blockCancel);
    try{
      await G.authorize(id);
      localStorage.setItem("desk-mode","google");localStorage.setItem("desk-show-demo","off");personalMode=mode="google";
      const state=G.accountsState(),done=state.filter(a=>a.connected).length;
      const el=$("accountState");if(el)el.textContent=state.map(a=>(a.connected?"✓ ":"・")+a.label).join("　");
      if(done<state.length){if(isCurrent())status.textContent=done+"/"+state.length+" アカウント接続済み。もう一度ボタンを押して次を接続してください。";button.textContent="次のアカウントを接続（"+done+"/"+state.length+"）";return}
      version++;data=empty();errors={};refreshed={};busy=false;
      closeModal();await sync();
    }catch(e){if(isCurrent())status.textContent=e.message}
    finally{button.disabled=false;if(isCurrent())$("local").disabled=false;$("close").disabled=false;$("dialog").removeEventListener("cancel",blockCancel)}
  };
  $("local").onclick=()=>{changeMode("local");stateMsg("");closeModal()};
}
function addTask(){if(mode==="google"&&(!G.signedIn()||!data.lists.length)){settings();return}openModal("タスク追加",'<form id="form"><label class="field">タスク名<input required maxlength="300" id="title" placeholder="例：パンフの修正確認"></label><label class="field">リスト<select id="list">'+data.lists.map(l=>'<option value="'+esc(l.id)+'">'+esc(l.title)+'</option>').join("")+'</select></label><label class="field">期限<input type="date" id="due"></label><label class="field">見込み時間（分）<input id="duration" type="number" min="1" max="999" step="1" placeholder="15"></label><button class="primaryaction" type="submit">追加する</button></form>');$("due").value=day();$("form").onsubmit=async ev=>{ev.preventDefault();if(writing)return;const title=$("title").value.trim(),due=$("due").value,minutes=$("duration").value,list=$("list").value;if(!title){modalMsg("タスク名を入力してください。");return}const notes=minutes?"目安："+minutes+"分":"";writing=true;const submit=ev.target.querySelector("button");submit.disabled=true;try{if(mode==="google")await G.insertTask(list,{title,notes,...(due?{due:due+"T00:00:00.000Z"}:{})});else{const updated=[...data.tasks,{id:crypto.randomUUID(),title,notes,due,list}];if(mode==="demo")saveDemoTasks(updated);else localStorage.setItem("desk-tasks",JSON.stringify(updated));data.tasks=updated}writing=false;closeModal();if(mode==="google")await sync();else render();if(!Object.keys(errors).length)stateMsg("タスクを追加しました。")}catch(e){modalMsg(e.message+" 反映状態を確認してから再度操作してください。")}finally{writing=false;submit.disabled=false}}}
async function complete(t){if(!t||writing||busy||t.completed)return;writing=true;render();try{if(mode==="google")await G.finishTask(t);else{const updated=data.tasks.map(x=>x===t?{...x,completed:new Date().toISOString()}:x);if(mode==="demo")saveDemoTasks(updated);else localStorage.setItem("desk-tasks",JSON.stringify(updated));data.tasks=updated}writing=false;if(mode==="google")await sync();else render();if(!Object.keys(errors).length)stateMsg("完了しました。")}catch(e){stateMsg(e.message);modalMsg(e.message)}finally{writing=false;render()}}
function docs(e=nextEvent(data.events,Date.now())){openModal("会議資料",e?'<h3>'+esc(e.title)+'</h3><p class="note">'+eventRow(e,Date.now())+"　"+esc(e.location)+'</p><div class="data-list">'+(e.attachments?.map(a=>'<p>'+safeLink(a.url,a.title)+'</p>').join("")||"この予定に添付資料はありません。")+'</div><div class="inline-links">'+safeLink(e.meet,"会議に参加")+safeLink(e.url,"Googleカレンダーで開く")+'</div>':'<p>資料を表示する予定がありません。</p>')}
function travelForm(e){if(!e)return;openModal("移動時間",'<p>'+esc(e.title)+'</p><p class="note">到着は予定の15分前として、出発時刻を計算します。地図の経路検索は行いません。</p><form id="tripForm"><label class="field">見込み移動時間（分）<input required id="trip" type="number" min="0" max="720" step="1"></label><button class="primaryaction">保存</button><button type="button" id="noTrip" class="secondary">移動なし</button></form>');$("trip").value=travel(e)??"";$("tripForm").onsubmit=ev=>{ev.preventDefault();localStorage.setItem(travelKey(e),String(Number($("trip").value)));closeModal();render()};$("noTrip").onclick=()=>{localStorage.setItem(travelKey(e),"off");closeModal();render()}}
document.addEventListener("click",ev=>{const focusButton=ev.target.closest("[data-task-focus]");if(focusButton){const task=data.tasks[Number(focusButton.dataset.taskFocus)];if(task){if($("dialog").open)closeModal();document.dispatchEvent(new CustomEvent("desktaskfocus",{detail:task.title}))}return}const tr=ev.target.closest("[data-travel]");if(tr)travelForm(data.events[Number(tr.dataset.travel)]);const t=ev.target.closest("[data-task]"),e=ev.target.closest("[data-event]");if(t)complete(data.tasks[Number(t.dataset.task)]);if(e)docs(data.events[Number(e.dataset.event)])});
$("sampleMode").onclick=()=>{
  if(writing||busy)return;
  changeMode(mode==="demo"?personalMode:"demo");stateMsg("");
  if(mode==="google"&&G.signedIn())sync();
};
$("connect").onclick=settings;$("sync").onclick=sync;$("allTasks").onclick=showTasks;$("add").onclick=addTask;$("docs").onclick=()=>docs();$("voice").onclick=()=>{openModal("ボイスメモ","");memoPanel($("body"),$("modalStatus")).catch(()=>modalMsg("この端末の録音データを読み込めませんでした。"))};
async function weather(){try{const res=await fetch("https://www.jma.go.jp/bosai/forecast/data/forecast/290000.json",{signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error();const report=(await res.json())[0],s=report.timeSeries[0],idx=s.timeDefines.findIndex(v=>day(v)===day()),area=s.areas.find(a=>a.area.code==="290010");if(idx<0||!area?.weathers?.[idx])return;const desc=area.weathers[idx].replace(/\s+/g,"");$("weather").textContent="奈良北部　"+(desc.startsWith("晴")?"晴れ":desc.startsWith("くも")?"くもり":desc.startsWith("雨")?"雨":desc.slice(0,5));$("weather").title="気象庁予報 · "+desc;weatherAt=Date.now()}catch{$("weather").textContent="奈良北部の天気 ↗";$("weather").title="気象庁で予報を確認"}}
function tick(){if(day()!==displayDay){displayDay=day();if(mode==="demo")data=demoData();else if(G.signedIn())sync()}render()}
render();if(new URLSearchParams(location.search).get("setup")==="google")settings();
if(mode==="google"){const auto=()=>G.reconnectSaved().then(ok=>{render();if(ok===true&&G.signedIn())sync()}).catch(()=>{});auto();document.addEventListener("pointerdown",()=>{if(!G.signedIn())auto()},{once:true})}weather();setInterval(()=>{if(!document.hidden)tick()},30000);setInterval(()=>{if(!document.hidden&&G.signedIn())sync();if(!document.hidden&&Date.now()-weatherAt>3600000)weather()},300000);document.addEventListener("visibilitychange",()=>{if(!document.hidden){tick();if(G.signedIn()&&Date.now()-(refreshed.tasks||0)>60000)sync()}})

