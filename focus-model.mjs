import {DAY, midnight} from "./model.mjs";

export function deadline(choice, now, next, time) {
  if (choice === "25") return now + 25 * 60000;
  if (choice === "next") return Number.isFinite(next) && next > now ? next : null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [h,m] = time.split(":").map(Number);
  const end = midnight(now) + (60*h+m)*60000;
  return end > now ? end : null;
}

export function todayRecord(sessions, now) {
  const start = midnight(now), end = start + DAY;
  let ms = 0, count = 0;
  for (const s of sessions) {
    if (!Number.isFinite(s.start) || !Number.isFinite(s.end) || s.end < s.start) continue;
    ms += Math.max(0, Math.min(s.end, end, now) - Math.max(s.start, start));
    if (s.end >= start && s.end <= now && s.end < end) count++;
  }
  return {minutes: Math.floor(ms / 60000), count};
}
