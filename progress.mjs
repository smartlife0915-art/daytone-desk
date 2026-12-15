const rows=document.querySelector("#progressRows");
const status=document.querySelector("#progressStatus");
const reload=document.querySelector("#progressReload");
const labels={in_progress:"進行中",waiting:"確認待ち",done:"完了"};
const fmt=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
let loading=false, signature="";
function node(tag,text,className){
  const el=document.createElement(tag);el.textContent=text;
  if(className)el.className=className;
  return el;
}
function draw(items){
  const fragment=document.createDocumentFragment();
  for(const item of items){
    const article=document.createElement("article");article.className="progress-row";
    const head=document.createElement("header"),time=node("time",fmt.format(new Date(item.updated_at)));
    time.dateTime=item.updated_at;time.title="最終更新（日本時間）";
    head.append(node("h3",item.project),node("span",labels[item.status],"progress-state"),time);
    article.append(head,node("p",item.summary));
    if(item.next_step)article.append(node("p","次にやること　"+item.next_step,"progress-next"));
    fragment.append(article);
  }
  rows.replaceChildren(fragment);
}
async function refresh(){
  if(loading)return;loading=true;reload.disabled=true;
  try{
    const response=await fetch("./api/progress",{cache:"no-store",headers:{Accept:"application/json"}});
    if(!response.ok)throw Error();
    const data=await response.json();
    if(data.mode==="static"){
      rows.replaceChildren();status.textContent="進捗の共有はSitesサーバーを接続すると利用できます。";return;
    }
    const {items}=data,updated=JSON.stringify(items);
    if(updated!==signature){draw(items);signature=updated}
    status.textContent=items.length?"":"ChatGPTで仕事デスクを選び、「この案件の進捗を記録して」と伝えると、ここに表示されます。";
  }catch{status.textContent=signature?"更新できませんでした。前回取得した内容を表示しています。":"進捗を取得できません。ログイン状態を確認して再度更新してください。"}
  finally{loading=false;reload.disabled=false}
}
reload.onclick=refresh;
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
setInterval(()=>{if(!document.hidden)refresh()},30000);refresh();
