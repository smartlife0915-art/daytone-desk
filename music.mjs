import {ownerSetup,siteConfig} from "./config.mjs";
import {parseMusicLink} from "./music-links.mjs";
import {loadGoogle} from "./google.mjs?v=4";

const $=id=>document.getElementById(id);
const message=text=>{ $("musicStatus").textContent=text; };
const playlistScope="https://www.googleapis.com/auth/youtube.readonly";
let ready=false, playbackFailed=false;
let current, player, generation=0, apiPromise, authGeneration=0;
let accessToken="", expiry=0, nextPage="", fetching=false;
let history=[];
try {
  const saved=JSON.parse(localStorage.getItem("desk-music-recent")||"[]");
  history=saved.filter(t=>{try{return t.link===parseMusicLink(t.link).link&&typeof t.title==="string"}catch{return false}}).slice(0,8);
} catch {}
function setOptions(select,items,prompt) {
  select.replaceChildren(new Option(prompt,""),...items.map(t=>new Option(t.title,t.link)));
}
function remember(link,title,cover="") {
  const name=title || history.find(t=>t.link===link)?.title || link;
  history=[{link,title:name,cover},...history.filter(t=>t.link!==link)].slice(0,8);
  try {localStorage.setItem("desk-music-recent",JSON.stringify(history))} catch {}
  renderHistory();
}
function renderHistory(){setOptions($("musicRecent"),history,"リンクを選択");$("recentWrap").hidden=!history.length}
renderHistory();
function playerAPI(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!apiPromise)apiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    const timer=setTimeout(fail,12000);
    function fail(){clearTimeout(timer);script.remove();apiPromise=null;reject(Error("再生ボタンはプレーヤー内にあります。"))}
    window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT)};
    script.src="https://www.youtube.com/iframe_api";script.onerror=fail;document.head.append(script);
  });
  return apiPromise;
}
function coverURL(value) {
  try {
    const url=new URL(value);
    return url.protocol==="https:" && ["i.ytimg.com","img.youtube.com","i9.ytimg.com"].includes(url.hostname) ? url.href : "";
  } catch {return ""}
}
function showCover(url) {
  const img=$("recordCover");
  if(url && img.getAttribute("src")===url)return;
  img.hidden=true;
  if(url)img.src=url;
  else img.removeAttribute("src");
}
$("recordCover").onload=()=>{$("recordCover").hidden=false};
$("recordCover").onerror=()=>{$("recordCover").hidden=true};
function thumbnail(id){return /^[\w-]{11}$/.test(id||"") ? "https://i.ytimg.com/vi/"+id+"/hqdefault.jpg" : ""}
function setCaption(title) {
  $("musicCaption").textContent=title;
  $("musicCaption").title=title;
}
async function fetchDetails(record) {
  try {
    const url=new URL("https://www.youtube.com/oembed");
    url.searchParams.set("url",record.video?"https://www.youtube.com/watch?v="+record.video:"https://www.youtube.com/playlist?list="+record.list);
    url.searchParams.set("format","json");
    const response=await fetch(url,{signal:AbortSignal.timeout(7000),credentials:"omit"});
    if(!response.ok)return;
    const details=await response.json();
    if(current!==record)return;
    record.title ||= typeof details.title==="string"?details.title:"";
    record.cover ||= coverURL(details.thumbnail_url);
    if(!record.playingVideo){setCaption(record.title||$("musicCaption").textContent);showCover(record.cover)}
    if(record.title || record.cover)remember(record.link,record.title,record.cover);
  }catch{/* A public thumbnail or the plain centre label is still available. */}
}
function displayPlayback(playing=false) {
  $("musicCard").classList.toggle("is-playing",playing);
  $("recordTransport").textContent=playing?"一時停止":"再生";
  $("recordLink").setAttribute("aria-label",!current?"曲を選ぶ":playing?"一時停止":"デスクで再生");
}
function stopPlayer() {
  generation++;ready=false;playbackFailed=false;
  if(player){try{player.destroy()}catch{}player=null}
  $("frameSlot").replaceChildren();$("deskPlayer").hidden=true;
  displayPlayback();$("playerNotice").textContent="";
  $("playerFallback").hidden=true;
}
function choose(link,title="",cover="") {
  let parsed;
  try{parsed=parseMusicLink(link)}catch(e){message(e.message);return false}
  if(current?.link===parsed.link)return true;
  stopPlayer();
  const saved=history.find(item=>item.link===parsed.link);
  const knownTitle=title||(saved?.title!==parsed.link?saved?.title:"")||"";
  const record={...parsed,title:knownTitle,cover:thumbnail(parsed.video)||coverURL(cover)||coverURL(saved?.cover)};
  current=record;
  $("musicURL").value=record.link;
  displayPlayback();$("recordTransport").hidden=false;
  setCaption(record.title||(parsed.video?"選択した曲":"選択したプレイリスト"));
  showCover(record.cover);remember(record.link,record.title,record.cover);
  if(!record.title||!record.cover)fetchDetails(record);
  message("");return true;
}
function syncTrack(target,record){
  const data=target.getVideoData?.();
  let id=data?.video_id;
  if(!thumbnail(id)){
    try{id=new URL(target.getVideoUrl()).searchParams.get("v")}catch{}
  }
  if(!thumbnail(id))return;
  record.playingVideo=id;
  if(record.list && !record.cover){record.cover=thumbnail(id);remember(record.link,record.title,record.cover)}
  showCover(thumbnail(id));
  if(data?.title){setCaption(data.title);if(!record.list){record.title=data.title;remember(record.link,data.title,record.cover)}}
  else if(record.list)setCaption(record.title||"選択したプレイリスト");
}
async function playOnDesk(){
  if(!current)return;
  stopPlayer();const gen=generation,record=current;
  if($("musicPanel").open)$("musicPanel").close();
  $("deskPlayer").hidden=false;
  $("stopDeskPlayer").focus({preventScroll:true});
  const url=new URL(record.embed);
  for(const [k,v] of Object.entries({enablejsapi:"1",playsinline:"1",origin:location.origin,controls:"1",autoplay:"1"}))url.searchParams.set(k,v);
  const frame=document.createElement("iframe");
  frame.title="YouTube 音楽プレーヤー";frame.allow="autoplay; encrypted-media; fullscreen; picture-in-picture";
  frame.allowFullscreen=true;frame.referrerPolicy="strict-origin-when-cross-origin";frame.src=url.href;
  $("frameSlot").replaceChildren(frame);$("playerNotice").textContent="再生するにはプレーヤーをタップしてください。";
  try{
    const yt=await playerAPI();if(gen!==generation)return;
    player=new yt.Player(frame,{events:{
      onReady(event){
        if(gen!==generation)return;
        ready=true;syncTrack(event.target,record);
      },
      onAutoplayBlocked(){if(gen===generation)$("playerNotice").textContent="再生ボタンをタップしてください。"},
      onStateChange(event){
        if(gen!==generation)return;
        const playing=event.data===yt.PlayerState.PLAYING;
        displayPlayback(playing);
        if(playing){syncTrack(event.target,record);$("playerNotice").textContent=""}
        if(event.data===yt.PlayerState.BUFFERING){
          $("recordTransport").textContent="一時停止";
          $("recordLink").setAttribute("aria-label","一時停止");
          $("playerNotice").textContent="曲を読み込み中…";
        }
        if(event.data===yt.PlayerState.ENDED)$("playerNotice").textContent="再生が終了しました。";
        if(event.data===yt.PlayerState.PAUSED)$("playerNotice").textContent="一時停止中";
      },
      onError(){if(gen!==generation)return;playbackFailed=true;displayPlayback();
        $("playerNotice").textContent="この曲はデスク内で再生できません。別の曲を選んでください。";
        $("playerFallback").hidden=false;
      }
    }});
  }catch(e){if(gen===generation)$("playerNotice").textContent=e.message}
}
function openPicker(){
  if($("musicPanel").open)return;
  if(!$("deskPlayer").hidden)stopPlayer();
  message("");
  $("musicURL").value=current?.link||history[0]?.link||"";
  $("musicPanel").showModal();
}
function togglePlayback(){
  if(!current||playbackFailed){openPicker();return}
  if($("deskPlayer").hidden){playOnDesk();return}
  if(!ready){$("playerNotice").textContent="小窓の再生ボタンを使えます。";return}
  const state=player.getPlayerState();
  if(state===window.YT.PlayerState.PLAYING || state===window.YT.PlayerState.BUFFERING)player.pauseVideo();
  else player.playVideo();
}
function selectAndPlay(link,title,cover){
  if(choose(link,title,cover))playOnDesk();
}
$("musicToggle").onclick=openPicker;
$("musicClose").onclick=()=>$("musicPanel").close();
$("recordLink").onclick=togglePlayback;
$("recordTransport").onclick=togglePlayback;
$("playerFallback").onclick=openPicker;
$("stopDeskPlayer").onclick=()=>{stopPlayer();$("recordLink").focus({preventScroll:true})};
$("musicForm").onsubmit=e=>{e.preventDefault();selectAndPlay($("musicURL").value)};
$("musicRecent").onchange=e=>{const t=history.find(x=>x.link===e.target.value);if(t)selectAndPlay(t.link,t.title===t.link?"":t.title,t.cover)};
document.addEventListener("deskprivacy",()=>{stopPlayer();if($("musicPanel").open)$("musicPanel").close()});
if(history.length)choose(history[0].link);
$("musicClient").value=localStorage.getItem("desk-music-client")||localStorage.getItem("desk-client")||"";
if(!ownerSetup){
  $("musicClient").closest("label").hidden=true;
  $("accountDetails").querySelector("a").hidden=true;
  $("accountDetails").querySelector(".note").textContent="Googleアカウントで所有しているプレイリストを読み込みます。";
  $("accountDetails").hidden=true;
  siteConfig.then(id=>{if(id)$("musicClient").value=id;$("accountDetails").hidden=!$("musicClient").value});
}
$("accountDetails").ontoggle=()=>{if($("accountDetails").open)loadGoogle().catch(e=>message(e.message))};
function clearAccount(){
  authGeneration++;accessToken="";expiry=0;nextPage="";fetching=false;
  $("librarySelect").replaceChildren();$("libraryWrap").hidden=true;$("moreLists").hidden=true;
  $("disconnectMusic").hidden=true;$("libraryButton").disabled=false;
}
async function loadLists(){
  if(fetching)return;
  if(!accessToken||Date.now()>=expiry){clearAccount();message("認証期限が切れました。YouTubeに再接続してください。");return}
  fetching=true;const gen=authGeneration, page=nextPage;
  $("moreLists").disabled=true;
  try{
    const url=new URL("https://www.googleapis.com/youtube/v3/playlists");
    for(const [k,v] of Object.entries({part:"snippet",mine:"true",maxResults:"50"}))url.searchParams.set(k,v);
    if(page)url.searchParams.set("pageToken",page);
    const response=await fetch(url,{headers:{Authorization:"Bearer "+accessToken},cache:"no-store"});
    const result=await response.json();if(gen!==authGeneration)return;
    if(!response.ok){if(response.status===401)clearAccount();throw Error("一覧を取得できませんでした。YouTube Data API v3の有効化とアカウントの許可を確認してください。")}
    const lists=(result.items||[]).map(p=>({title:p.snippet.title,cover:p.snippet.thumbnails?.medium?.url||p.snippet.thumbnails?.default?.url,link:"https://music.youtube.com/playlist?list="+encodeURIComponent(p.id)}));
    if(!page)setOptions($("librarySelect"),[],"再生するリストを選択");
    for(const list of lists){const option=new Option(list.title,list.link);option.dataset.cover=coverURL(list.cover);$("librarySelect").add(option)}
    nextPage=result.nextPageToken||"";$("moreLists").hidden=!nextPage;
    $("libraryWrap").hidden=$("librarySelect").options.length<2;
    message($("libraryWrap").hidden?"このチャンネルには取得できるプレイリストがありません。":"プレイリストを選んでください。");
  }catch(e){if(gen===authGeneration||!accessToken)message(e.message)}finally{if(gen===authGeneration){fetching=false;$("moreLists").disabled=false}}
}
$("libraryButton").onclick=async()=>{
  const id=$("musicClient").value.trim();if(!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(id)){message("ウェブ用クライアントIDを入力してください。共有リンクはIDなしで使えます。");return}
  if(!window.google?.accounts?.oauth2){try{await loadGoogle();message("もう一度「YouTubeに接続」を押してください。")}catch(e){message(e.message)}return}
  clearAccount();const gen=authGeneration;$("libraryButton").disabled=true;
  const api=window.google.accounts.oauth2;
  try{
    const client=api.initTokenClient({client_id:id,scope:playlistScope,include_granted_scopes:false,callback:async result=>{
      if(gen!==authGeneration)return;$("libraryButton").disabled=false;
      if(result.error||!api.hasGrantedAllScopes(result,playlistScope)){message("プレイリストの読み取りが許可されませんでした。");return}
      accessToken=result.access_token;expiry=Date.now()+Number(result.expires_in)*1000;
      try{localStorage.setItem("desk-music-client",id)}catch{}
      $("disconnectMusic").hidden=false;await loadLists();
    },error_callback:()=>{if(gen===authGeneration){$("libraryButton").disabled=false;message("アカウントを接続できませんでした。再度お試しください。")}}});
    client.requestAccessToken({prompt:"select_account"});
  }catch{if(gen===authGeneration){$("libraryButton").disabled=false;message("Googleの接続設定を確認してください。")}}
};
$("librarySelect").onchange=e=>{const option=e.target.selectedOptions[0];if(option?.value)selectAndPlay(option.value,option.text,option.dataset.cover)};
$("moreLists").onclick=loadLists;
$("disconnectMusic").onclick=()=>{clearAccount();message("このセッションのYouTube接続を終了しました。")};

