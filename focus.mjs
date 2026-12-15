import {day} from "./model.mjs";
import {deadline, todayRecord} from "./focus-model.mjs";

const $ = id => document.getElementById(id);
const root = document.documentElement;
const dial = $("orbit");
const activeKey = "desk-focus-active";
const historyPrefix = "desk-focus-log-";
const read = key => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
function setView(key,value) {
  root.dataset[key] = value;
  localStorage.setItem("desk-view-"+key,value);
}
function updateAppearance() {
  const theme = root.dataset.theme || "concrete";
  document.querySelectorAll("[data-skin]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.skin === theme)));
  $("clockSize").value = root.dataset.clockSize || "standard";
  $("showGraph").checked = root.dataset.hideGraph !== "yes";
  $("showProgress").checked = root.dataset.hideProgress !== "yes";
  const filming = root.dataset.privacy === "on";
  $("privacy").textContent = filming ? "撮影モードを終了" : "撮影モード";
  $("privacy").setAttribute("aria-pressed",String(filming));
  if (filming) document.dispatchEvent(new Event("deskprivacy"));
}
$("privacy").onclick = () => {
  setView("privacy",root.dataset.privacy === "on" ? "off" : "on");
  updateAppearance();
};
$("appearance").onclick = () => { updateAppearance(); $("viewDialog").showModal(); };
$("closeView").onclick = () => $("viewDialog").close();
document.querySelectorAll("[data-skin]").forEach(button => button.onclick = () => {
  setView("theme",button.dataset.skin); updateAppearance();
});
$("clockSize").onchange = e => setView("clockSize",e.target.value);
$("showGraph").onchange = e => setView("hideGraph",e.target.checked ? "" : "yes");
$("showProgress").onchange = e => setView("hideProgress",e.target.checked ? "" : "yes");
updateAppearance();

function metrics() {
  const sessions = Object.keys(localStorage).filter(key => key.startsWith(historyPrefix)).map(read).filter(Boolean);
  const result = todayRecord(sessions,Date.now());
  const completed = dial.dataset.completed;
  return {...result,tasks: completed == null || completed === "" ? null : Number(completed)};
}
function updateRecap() {
  const {minutes,count,tasks} = metrics();
  $("recapDate").textContent = day().replaceAll("-",".");
  $("recapMinutes").textContent = minutes+"分";
  $("recapSessions").textContent = count+"回";
  $("recapTasks").textContent = tasks === null ? "未取得" : tasks+"件";
}
function updateSchedule() {
  const available = Number(dial.dataset.nextTarget) > Date.now();
  $("untilNext").disabled = !available;
  $("untilNext").textContent = (dial.dataset.nextLabel || "次の予定まで") + (available ? "" : "（予定なし）");
  if (!available && $("focusChoice").value === "next") $("focusChoice").value = "25";
  updateRecap();
}
$("focusChoice").onchange = e => {
  $("timeWrap").hidden = e.target.value !== "time";
  $("focusTime").required = !$("timeWrap").hidden;
};
function showTimer(active) {
  root.toggleAttribute("data-focusing",Boolean(active));
  $("focusForm").hidden = Boolean(active);
  if(active)$("focusSettings").open=false;
  $("activeFocus").hidden = !active;
  $("activeTitle").textContent = active?.title || "";
  const remaining = active ? Math.max(0,Math.ceil((active.end-Date.now())/1000)) : 0;
  $("focusDigits").textContent = active ? Math.floor(remaining/60)+":"+String(remaining%60).padStart(2,"0") : "25:00";
  if (active) dial.dataset.focusMarks = Math.min(60,Math.ceil(remaining*60000/(active.end-active.start)));
  else delete dial.dataset.focusMarks;
  dial.dispatchEvent(new Event("countdownchange"));
}
const exclusive = fn => navigator.locks ? navigator.locks.request("desk-focus",fn) : Promise.resolve().then(fn);
function archive(active,end) {
  localStorage.setItem(historyPrefix+active.id,JSON.stringify({start:active.start,end:Math.min(active.end,Math.max(active.start,end))}));
  localStorage.removeItem(activeKey);
}
function reportFailure() { $("focusNotice").textContent = "端末に記録できませんでした。ブラウザの保存設定を確認してください。"; }
async function start(title,choice,time) {
  try {
    await exclusive(() => {
      const now = Date.now(), previous = read(activeKey);
      if (previous && previous.end > now) {
        $("focusNotice").textContent = "進行中の集中タイマーがあります。"; showTimer(previous); return;
      }
      if (previous) archive(previous,previous.end);
      const end = deadline(choice,now,Number(dial.dataset.nextTarget),time);
      if (!end) { $("focusNotice").textContent = "これからの終了時刻を選んでください。"; return; }
      const active = {id:crypto.randomUUID(),title:title.trim()||"集中時間",start:now,end};
      localStorage.setItem(activeKey,JSON.stringify(active));
      $("focusNotice").textContent = ""; showTimer(active); updateRecap();
    });
  } catch { reportFailure(); }
}
let ending = false;
async function finish(id,automatic) {
  if (ending) return;
  ending = true;
  try {
    await exclusive(() => {
      const active = read(activeKey);
      if (active?.id === id && (!automatic || active.end <= Date.now())) {
        archive(active,Date.now());
        $("focusNotice").textContent = "集中時間を記録しました。";
        $("focusTitle").value = "";
      }
      showTimer(read(activeKey)); updateRecap();
    });
  } catch { reportFailure(); } finally { ending = false; }
}
function tick() {
  const active = read(activeKey);
  if (active && active.end <= Date.now()) { finish(active.id,true); return; }
  showTimer(active);
}
$("quickFocus").onclick = () => start($("focusTitle").value,"25","");
$("adjustFocus").onclick = () => {
  const details=$("focusSettings");
  details.open=true;
  $("focusTitle").focus();
};
$("focusForm").onsubmit = e => { e.preventDefault(); start($("focusTitle").value,$("focusChoice").value,$("focusTime").value); };
$("finishFocus").onclick = () => {const active = read(activeKey); if(active) finish(active.id,false);};
document.addEventListener("desktaskfocus",e => start(e.detail,"25",""));
document.addEventListener("deskschedule",updateSchedule);
document.addEventListener("visibilitychange",() => { if(!document.hidden){ tick(); updateSchedule(); } });
window.addEventListener("pageshow",() => {tick(); updateSchedule();});
window.addEventListener("storage",e => {
  if (!e.key || e.key === activeKey || e.key.startsWith(historyPrefix)) { tick(); updateRecap(); }
});
updateSchedule(); tick();
setInterval(() => { if(!document.hidden)tick(); },1000);

$("saveRecap").onclick = async () => {
  const {minutes,count,tasks} = metrics();
  const c = document.createElement("canvas"); c.width=1080; c.height=1350;
  const ctx = c.getContext("2d");
  if (!ctx) { $("exportStatus").textContent="画像を生成できませんでした。"; return; }
  const gradient = ctx.createLinearGradient(0,0,1080,1350);
  gradient.addColorStop(0,"#323632"); gradient.addColorStop(1,"#121412");
  ctx.fillStyle=gradient; ctx.fillRect(0,0,1080,1350);
  function line(text,x,y,size,color="#eeeFEB") {
    ctx.fillStyle=color; ctx.font=size+"px -apple-system, sans-serif"; ctx.fillText(text,x,y);
  }
  line("DAYTONE",78,126,38); line(day().replaceAll("-","."),78,191,34,"#c3c8c0");
  ctx.strokeStyle="#687167"; ctx.lineWidth=2;
  for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(540,568,358-i*11,301-i*11,-.36,0,Math.PI*2);ctx.stroke();}
  ctx.textAlign="center"; line("今日の集中時間",540,497,38); line(String(minutes),540,646,130); line("分",540,717,36);
  ctx.textAlign="left"; ctx.fillStyle="#727971";ctx.fillRect(78,990,924,2);
  line("集中セッション",78,1078,34,"#bfc6bd");line("完了タスク",600,1078,34,"#bfc6bd");
  line(count+" 回",78,1198,74);line(tasks===null?"未取得":tasks+" 件",600,1198,tasks===null?54:74);
  try {
    const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
    if(!blob)throw Error();
    const url=URL.createObjectURL(blob), link=document.createElement("a");
    link.href=url;link.download="DAYTONE-"+day()+".png";document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    $("exportStatus").textContent="保存用の画像を作成しました。";
  }catch{$("exportStatus").textContent="画像を保存できませんでした。";}
};
