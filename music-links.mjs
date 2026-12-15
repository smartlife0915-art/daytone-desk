const hosts = new Set(["music.youtube.com","youtube.com","www.youtube.com","m.youtube.com","youtu.be"]);
const videoPattern = /^[\w-]{11}$/;
const listPattern = /^[\w-]{2,160}$/;
export function parseMusicLink(value) {
  let url;
  try { url = new URL(value.trim()); } catch { throw Error("共有リンクを貼り付けてください。"); }
  if (url.protocol !== "https:" || !hosts.has(url.hostname) || url.username || url.password || url.port)
    throw Error("YouTube MusicまたはYouTubeの共有リンクを入力してください。");
  const list = url.searchParams.get("list") || "";
  let video = "";
  if (url.hostname === "youtu.be") video = url.pathname.slice(1);
  else if (url.pathname === "/watch") video = url.searchParams.get("v") || "";
  else if (/^\/(?:shorts|live)\//.test(url.pathname)) video = url.pathname.split("/")[2] || "";
  else if (url.pathname !== "/playlist") throw Error("曲の「共有」、またはプレイリストの「共有」からリンクをコピーしてください。");
  if ((video && !videoPattern.test(video)) || (list && !listPattern.test(list)) || (!video && !list))
    throw Error("曲またはプレイリストのIDを確認できませんでした。");
  const link = new URL(video ? "https://music.youtube.com/watch" : "https://music.youtube.com/playlist");
  const embed = new URL("https://www.youtube.com/embed/" + (video || "videoseries"));
  if (video) link.searchParams.set("v",video);
  if (list) { link.searchParams.set("list",list); embed.searchParams.set("list",list); }
  return {video,list,link:link.href,embed:embed.href};
}

