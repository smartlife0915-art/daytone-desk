import {DAY, day, midnight} from "./model.mjs";

const agenda = [
  [9, 0, 30, "凪野工務店｜見学会広告の定例", "オンライン"],
  [10, 0, 60, "つむぎクリニック｜採用リール編集", "制作デスク"],
  [11, 30, 45, "喫茶ミナモ｜新メニュー撮影", "店舗スタジオ"],
  [13, 30, 45, "凪野工務店｜見学会LPのデザイン", "制作デスク"],
  [15, 0, 30, "港町ホテル｜宿泊プランの打ち合わせ", "オンライン"],
  [16, 30, 45, "喫茶ミナモ｜写真のセレクト作業", "制作デスク"]
];
const openTasks = [
  ["見学会広告の見出しを3案に絞る", 15, 0],
  ["採用リールの字幕を確認する", 20, 0],
  ["新メニューの写真を8枚選ぶ", 25, 0],
  ["宿泊プランの提案書に見積を追加", 30, 0],
  ["撮影用の香盤表を仕上げる", 20, 1]
];
const finished = [
  "広告の配信結果を集計", "撮影カット表を共有", "原稿の表記ゆれを確認",
  "予約ページの導線を確認", "投稿文の初稿を作成", "縦型動画の音量を調整"
];
const storageKey = "desk-demo-tasks-v1";

export function demoData(now = Date.now()) {
  const today = midnight(now);
  const meetings = [...agenda.map(row => [today, row]), [today + DAY, [9, 30, 30, "つむぎクリニック｜初稿レビュー会議", "オンライン"]]];
  const events = meetings.map(([date, [hour, minute, duration, title, location]], index) => {
    const start = date + (60 * hour + minute) * 60000;
    return {id:"demo-" + day(date) + "-" + index, title, location, start, end:start + duration * 60000};
  });
  const tasks = openTasks.map(([title, duration, offset], i) => ({
    id:"demo-open-" + i, list:"demo", title, notes:"目安：" + duration + "分", due:day(today + offset * DAY)
  }));
  [3, 5, 2, 4, 6, 3, 2].forEach((count, i) => {
    const date = today - (6 - i) * DAY;
    for (let j = 0; j < count; j++) {
      tasks.push({id:"demo-done-" + i + "-" + j, list:"demo", title:finished[(j + i) % finished.length],
        due:day(date), completed:new Date(Math.min(now, date + (8 + j) * 3600000)).toISOString()});
    }
  });
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  return {events, tasks:saved?.date === day(today) && Array.isArray(saved.tasks) ? saved.tasks : tasks, lists:[{id:"demo",title:"サンプル案件"}]};
}
export function saveDemoTasks(tasks) {
  localStorage.setItem(storageKey, JSON.stringify({date:day(),tasks}));
}
