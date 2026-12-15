// DAYTONE Google連携（複数アカウント対応版）
// 4つのGoogleアカウントの予定とタスクをまとめて表示する。
// 接続はアカウントごとに1回ずつ許可する。トークンはメモリ内のみ保持。
const CAL = "https://www.googleapis.com/calendar/v3";
const TASK = "https://tasks.googleapis.com/tasks/v1";
const scopes = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/tasks",
];
export const ACCOUNTS = [
  { email: "smartlife0915@gmail.com", label: "メイン" },
  { email: "iaorana15@gmail.com", label: "iaorana" },
  { email: "nikke.co.jp1110@gmail.com", label: "NIKKE" },
  { email: "uedaclinic.yamatotakada@gmail.com", label: "クリニック" },
];
const tokens = new Map();
try { for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem("desk-tokens") || "{}"))) if (Date.now() < v.expires) tokens.set(k, v); } catch {}
const saveTokens = () => { try { sessionStorage.setItem("desk-tokens", JSON.stringify(Object.fromEntries(tokens))); } catch {} };
let loading;
const connectedEmails = () => {
  try {
    const saved = JSON.parse(localStorage.getItem("desk-accounts") || "[]");
    return ACCOUNTS.filter((a) => saved.includes(a.email));
  } catch { return []; }
};
const markConnected = (email) => {
  const set = new Set(connectedEmails().map((a) => a.email));
  set.add(email);
  localStorage.setItem("desk-accounts", JSON.stringify([...set]));
};
export const accountsState = () => ACCOUNTS.map((a) => ({
  ...a,
  connected: connectedEmails().some((c) => c.email === a.email),
  signedIn: Boolean(tokens.get(a.email) && Date.now() < tokens.get(a.email).expires),
}));
export const remainingCount = () => accountsState().filter((a) => !a.connected).length;
export const signedIn = () => [...tokens.values()].some((t) => Date.now() < t.expires);
export function forget() { tokens.clear(); }
export function loadGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    const fail = () => { script.remove(); loading = null; reject(new Error("Googleの認証画面を読み込めません。通信を確認して再度お試しください。")); };
    script.onload = () => (window.google?.accounts?.oauth2 ? resolve() : fail());
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}
function requestToken(id, account, prompt) {
  return new Promise((resolve, reject) => {
    const api = window.google.accounts.oauth2;
    const client = api.initTokenClient({
      client_id: id, scope: scopes.join(" "), hint: account.email,
      callback: (r) => {
        if (r.error || !api.hasGrantedAllScopes(r, ...scopes)) {
          reject(new Error(account.label + "：カレンダーの参照とタスクの更新の両方を許可してください。")); return;
        }
        tokens.set(account.email, { token: r.access_token, expires: Date.now() + Number(r.expires_in) * 1000 }); saveTokens();
        markConnected(account.email);
        resolve(account);
      },
      error_callback: (e) => reject(new Error(e.type === "popup_closed" ? "Google連携をキャンセルしました。" : "認証画面を開けません。Safariでこのサイトを開いてお試しください。")),
    });
    client.requestAccessToken({ prompt, hint: account.email });
  });
}
export async function authorize(id) {
  localStorage.setItem("desk-client-id", id);
  const next = ACCOUNTS.find((a) => !connectedEmails().some((c) => c.email === a.email));
  if (!next) {
    const stale = ACCOUNTS.find((a) => !(tokens.get(a.email) && Date.now() < tokens.get(a.email).expires));
    if (stale) await requestToken(id, stale, "");
    return accountsState();
  }
  await requestToken(id, next, "select_account");
  return accountsState();
}
async function ensureTokens() {
  const id = localStorage.getItem("desk-client-id") || "";
  const targets = connectedEmails();
  if (!targets.length) throw new Error("Googleに再接続してください。");
  for (const account of targets) {
    const t = tokens.get(account.email);
    if (t && Date.now() < t.expires - 60000) continue;
    if (!id) continue;
    try { await loadGoogle(); await requestToken(id, account, ""); } catch {}
  }
  const usable = targets.filter((a) => { const t = tokens.get(a.email); return t && Date.now() < t.expires; });
  if (!usable.length) throw new Error("Googleの認証期限が切れました。再接続してください。");
  return usable;
}
async function request(account, path, options = {}) {
  const entry = tokens.get(account.email);
  if (!entry || Date.now() >= entry.expires) throw new Error(account.label + "：Googleに再接続してください。");
  const token = entry.token;
  const response = await fetch(path, { ...options, headers: { Authorization: "Bearer " + token, ...(options.body ? { "Content-Type": "application/json" } : {}) }, cache: "no-store" });
  if (!response.ok) {
    if (response.status === 401) tokens.delete(account.email);
    const err = await response.json().catch(() => ({}));
    throw new Error((response.status === 401 ? account.label + "：Googleに再接続してください。" : response.status === 403 ? account.label + "：Google側のAPI設定と許可を確認してください。" : account.label + "：Googleとの通信に失敗しました。") + " " + (err.error?.message || response.status));
  }
  return response.status === 204 ? {} : response.json();
}
async function pages(account, path, params) {
  let all = [], pageToken = "";
  do {
    const query = new URLSearchParams(params);
    if (pageToken) query.set("pageToken", pageToken);
    const data = await request(account, path + "?" + query);
    all.push(...(data.items || []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return all;
}
async function mapLimited(items, fn) {
  const result = new Array(items.length); let cursor = 0;
  async function run() { while (cursor < items.length) { const i = cursor++; result[i] = await fn(items[i]); } }
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, run));
  return result;
}
async function calendarOf(account, start, end) {
  const calendars = (await pages(account, CAL + "/users/me/calendarList", { maxResults: "250" })).filter((c) => (c.selected || c.primary) && !c.deleted);
  const collections = await mapLimited(calendars, async (c) =>
    (await pages(account, CAL + "/calendars/" + encodeURIComponent(c.id) + "/events", { timeMin: new Date(start).toISOString(), timeMax: new Date(end).toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "2500", timeZone: "Asia/Tokyo" }))
      .filter((e) => e.status !== "cancelled" && !e.attendees?.some((a) => a.self && a.responseStatus === "declined"))
      .map((e) => ({ id: account.email + "|" + c.id + "/" + e.id, shared: e.iCalUID, account: account.label, title: e.summary || "予定あり", start: Date.parse(e.start.dateTime || e.start.date + "T00:00:00+09:00"), end: Date.parse(e.end.dateTime || e.end.date + "T00:00:00+09:00"), allDay: !!e.start.date, busy: e.transparency !== "transparent", location: e.location || "", url: e.htmlLink, meet: e.conferenceData?.entryPoints?.find((x) => x.entryPointType === "video")?.uri || e.hangoutLink, attachments: (e.attachments || []).map((a) => ({ title: a.title || "添付資料", url: a.fileUrl })) })));
  return collections.flat();
}
export async function readCalendar(start, end) {
  const accounts = await ensureTokens();
  const settled = await Promise.allSettled(accounts.map((a) => calendarOf(a, start, end)));
  const events = settled.filter((s) => s.status === "fulfilled").flatMap((s) => s.value);
  if (!events.length && settled.every((s) => s.status === "rejected")) throw settled[0].reason;
  const seen = new Set();
  return events.filter((e) => { const k = (e.shared || e.id) + "@" + e.start; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.start - b.start);
}
async function tasksOf(account) {
  const lists = await pages(account, TASK + "/users/@me/lists", { maxResults: "100" });
  const taggedLists = lists.map((l) => ({ ...l, id: account.email + "|" + l.id, title: account.label + "・" + (l.title || "リスト"), account: account.label }));
  const items = await mapLimited(lists, async (l) =>
    (await pages(account, TASK + "/lists/" + encodeURIComponent(l.id) + "/tasks", { showCompleted: "true", showHidden: "true", showAssigned: "true", maxResults: "100" }))
      .filter((t) => !t.deleted)
      .map((t) => ({ id: t.id, list: account.email + "|" + l.id, account: account.label, title: t.title || "無題", notes: t.notes || "", due: t.due?.slice(0, 10) || "", completed: t.status === "completed" ? t.completed || t.updated : null })));
  return { lists: taggedLists, tasks: items.flat() };
}
export async function readTasks() {
  const accounts = await ensureTokens();
  const settled = await Promise.allSettled(accounts.map((a) => tasksOf(a)));
  const ok = settled.filter((s) => s.status === "fulfilled").map((s) => s.value);
  if (!ok.length) throw settled[0].reason;
  return { lists: ok.flatMap((r) => r.lists), tasks: ok.flatMap((r) => r.tasks) };
}
function splitTagged(tagged) {
  const i = String(tagged).indexOf("|");
  if (i < 0) return { account: connectedEmails()[0], id: tagged };
  const email = String(tagged).slice(0, i);
  return { account: ACCOUNTS.find((a) => a.email === email) || { email, label: email }, id: String(tagged).slice(i + 1) };
}
export const finishTask = (t) => {
  const { account, id } = splitTagged(t.list);
  return request(account, TASK + "/lists/" + encodeURIComponent(id) + "/tasks/" + encodeURIComponent(t.id), { method: "PATCH", body: JSON.stringify({ status: "completed" }) });
};
export const insertTask = (list, task) => {
  const { account, id } = splitTagged(list);
  return request(account, TASK + "/lists/" + encodeURIComponent(id) + "/tasks", { method: "POST", body: JSON.stringify(task) });
};

// 開いたときに、許可済みアカウントへ自動でつなぎ直す（リダイレクト方式、2026-12-15）
// Safariは操作なしのポップアップを止めるため、prompt=noneのリダイレクトで順に取得する。
const REDIRECT = location.origin + location.pathname;
function parseReturn() {
  if (!location.hash.includes("access_token") && !location.hash.includes("error")) return false;
  const q = new URLSearchParams(location.hash.slice(1));
  const email = q.get("state") || "";
  if (q.get("access_token") && ACCOUNTS.some((a) => a.email === email)) {
    tokens.set(email, { token: q.get("access_token"), expires: Date.now() + Number(q.get("expires_in") || 3600) * 1000 });
    saveTokens(); markConnected(email);
  } else if (email) {
    const failed = new Set(JSON.parse(sessionStorage.getItem("desk-auto-failed") || "[]"));
    failed.add(email);
    sessionStorage.setItem("desk-auto-failed", JSON.stringify([...failed]));
  }
  history.replaceState(null, "", location.pathname + location.search);
  return true;
}
export async function reconnectSaved() {
  const returned = parseReturn();
  const failed = new Set(JSON.parse(sessionStorage.getItem("desk-auto-failed") || "[]"));
  const targets = connectedEmails().filter((a) => { const t = tokens.get(a.email); return !failed.has(a.email) && !(t && Date.now() < t.expires - 60000); });
  if (!targets.length) { sessionStorage.removeItem("desk-auto"); return signedIn(); }
  if (!returned && sessionStorage.getItem("desk-auto")) return signedIn(); // 失敗時のループ防止
  let id = localStorage.getItem("desk-client-id") || "";
  if (!id) {
    try { id = (await (await fetch("./api/config", { cache: "no-store" })).json()).googleClientId || ""; } catch {}
    if (id) localStorage.setItem("desk-client-id", id);
  }
  if (!id) return signedIn();
  sessionStorage.setItem("desk-auto", "1");
  const a = targets[0];
  const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
    client_id: id, redirect_uri: REDIRECT, response_type: "token",
    scope: scopes.join(" "), hint: a.email, login_hint: a.email, prompt: "none", state: a.email,
  });
  location.href = url;
  return "redirect";
}
