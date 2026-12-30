// My Journal — phone alert sender (Supabase Edge Function named: push-cron)
// Runs every minute (scheduled by the SQL in supabase-setup.sql, part 2) and
// sends Web Push alerts. Also answers the "Send a test alert" button in the app.
// Secrets needed (Edge Functions -> Secrets): VAPID_PUBLIC, VAPID_PRIVATE,
// VAPID_SUBJECT (like mailto:you@example.com), CRON_SECRET.
import webpush from "npm:web-push@3.6.7";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SB_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") || "";
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com",
  Deno.env.get("VAPID_PUBLIC")!,
  Deno.env.get("VAPID_PRIVATE")!,
);

// ===== CORE:START (pure logic — decides which alerts are due and what they say)
const ALERT_DEFS = [
  { id: "checkin", i: "🌅", l: "Morning check-in", time: "08:00" },
  { id: "sleeplog", i: "🛌", l: "Log last night’s sleep", time: "09:30" },
  { id: "water", i: "💧", l: "Water reminder", time: "10:00" },
  { id: "mood", i: "🙂", l: "Mood check-in", time: "15:00" },
  { id: "evening", i: "🌙", l: "Evening routine", time: "21:30" },
  { id: "gratitude", i: "🌼", l: "Gratitude time", time: "21:00" },
  { id: "bed", i: "😴", l: "Bedtime wind-down", time: "22:15" },
  { id: "breakfast", i: "🍳", l: "Log breakfast", time: "10:00" },
  { id: "lunch", i: "🍛", l: "Log lunch", time: "14:30" },
  { id: "dinner", i: "🍽️", l: "Log dinner", time: "21:00" },
  { id: "protein", i: "🥚", l: "Protein check", time: "18:30" },
  { id: "sugar", i: "🍬", l: "Sugar watch", time: "16:30" },
  { id: "weight", i: "⚖️", l: "Weekly weigh-in", time: "08:30", dow: 1 },
  { id: "cycle", i: "🌸", l: "Period prediction", time: "09:00" },
  { id: "symptoms", i: "🩺", l: "Log symptoms", time: "21:00" },
  { id: "chores", i: "🧺", l: "Overdue chores", time: "18:00" },
  { id: "restock", i: "🛒", l: "Grocery restock", time: "17:30" },
  { id: "subs", i: "💳", l: "Subscription renewals", time: "09:00" },
  { id: "budget", i: "💸", l: "Budget warning", time: "20:00" },
  { id: "spendlog", i: "🧾", l: "Log today’s spending", time: "21:15" },
  { id: "weekly", i: "✨", l: "Weekly review", time: "19:00", dow: 0 },
  { id: "monthly", i: "🗓️", l: "Monthly review", time: "09:00", dom: 1 },
];
const toMin = (t: string) => { const [h, m] = String(t || "00:00").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const addDays = (d: string, n: number) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const diffDays = (a: string, b: string) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5);
const t12 = (t: string) => { const [h, m] = String(t || "00:00").split(":").map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

function localParts(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" });
  const p: Record<string, string> = {};
  f.formatToParts(now).forEach((x) => (p[x.type] = x.value));
  const hour = p.hour === "24" ? 0 : +p.hour;
  return { date: `${p.year}-${p.month}-${p.day}`, min: hour * 60 + +p.minute, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), dom: +p.day };
}
function inQuiet(q: any, min: number) {
  if (!q || !q.on) return false;
  const a = toMin(q.from), b = toMin(q.to);
  return a > b ? (min >= a || min < b) : (min >= a && min < b);
}
function foodTot(D: any, date: string) {
  const e = (D.food || []).filter((x: any) => x.date === date);
  const s = (k: string) => e.reduce((a: number, x: any) => a + (+x[k] || 0), 0);
  return { kcal: s("kcal"), p: s("p"), s: s("s"), n: e.length };
}
function targets(pr: any) {
  const age = +pr.age || 30, h = +pr.height || 165, w = +pr.weight || 60;
  const sx = pr.sex === "male" ? 5 : pr.sex === "female" ? -161 : -78;
  const kc = Math.round(((10 * w + 6.25 * h - 5 * age + sx) * (+pr.act || 1.375)) / 10) * 10;
  return { kcal: kc, protein: Math.round(w * ((+pr.act || 1.375) >= 1.55 ? 1.2 : 1)), sugar: Math.round((kc * 0.1) / 4) };
}
function schedOn(h: any, date: string) {
  return !(h.days && h.days.length) || h.days.includes(new Date(date + "T00:00:00Z").getUTCDay());
}
function choreDue(c: any, T: string): string {
  const dow = (k: string) => new Date(k + "T00:00:00Z").getUTCDay();
  if (c.days && c.days.length) {
    const base = c.lastDone ? addDays(c.lastDone, 1) : (c.start || T);
    for (let i = 0; i < 14; i++) { const k = addDays(base, i); if (c.days.includes(dow(k))) return k; }
    return base;
  }
  return c.lastDone ? addDays(c.lastDone, c.every || 1) : (c.start || T);
}
function cycleInfo(D: any, today: string) {
  const P = [...((D.cycle && D.cycle.periods) || [])].sort((a: any, b: any) => a.start.localeCompare(b.start));
  const lens = P.slice(1).map((q: any, i: number) => diffDays(q.start, P[i].start));
  const avgC = lens.length ? Math.round(lens.reduce((a: number, b: number) => a + b, 0) / lens.length) : 28;
  const last = P[P.length - 1];
  return { last, active: !!(last && !last.end), untilNext: last ? diffDays(addDays(last.start, avgC), today) : null };
}
function alertBody(id: string, D: any, L: { date: string }, p: any): string | null {
  const T = L.date, pr = D.profile || {}, wg = +pr.water || 8;
  const hasMeal = (m: string) => (D.food || []).some((x: any) => x.date === T && x.meal === m);
  switch (id) {
    case "checkin": return "Time for your check-in — tick your routines and log last night’s sleep.";
    case "sleeplog": return (D.sleep || {})[T] ? null : "Log last night’s sleep so your routines update.";
    case "water": return `${(D.water || {})[T] || 0} of ${wg} glasses so far. Have a glass now.`;
    case "mood": { const m = (D.moods || {})[T]; return m && m.mood ? null : "How are you feeling? Take ten seconds to check in."; }
    case "evening": {
      const hs = (D.habits || []).filter((h: any) => !h.auto && (!h.freq || h.freq === "daily") && schedOn(h, T));
      const n = hs.filter((h: any) => !(((D.hlog || {})[T]) || []).includes(h.id)).length;
      return n ? `${n} routine${n > 1 ? "s are" : " is"} still open for today.` : null;
    }
    case "gratitude": return ((D.grat || {})[T] || []).some(Boolean) ? null : "Write three good things from today.";
    case "bed": return `Start winding down to be in bed by ${t12(pr.bedGoal || "22:30")}.`;
    case "breakfast": return hasMeal("Breakfast") ? null : "You haven’t logged breakfast yet — add it while you remember.";
    case "lunch": return hasMeal("Lunch") ? null : "You haven’t logged lunch yet — add it while you remember.";
    case "dinner": return hasMeal("Dinner") ? null : "You haven’t logged dinner yet — add it while you remember.";
    case "protein": { const t = foodTot(D, T), g = targets(pr); return t.n && t.p < g.protein * 0.7 ? `Protein is at ${Math.round(t.p)} of ${g.protein} g — add something protein-rich this evening.` : null; }
    case "sugar": { const t = foodTot(D, T), g = targets(pr); return t.s > g.sugar ? `Sugar is at ${Math.round(t.s)} g, above your ~${g.sugar} g limit — go easy for the rest of the day.` : null; }
    case "weight": return "Weekly weigh-in: log your weight in Food.";
    case "symptoms": return pr.cycle && !((D.symptoms || {})[T] || []).length ? "Log how you feel today — it builds a useful picture of your cycle." : null;
    case "cycle": {
      if (!pr.cycle) return null;
      const c = cycleInfo(D, T);
      return c.last && !c.active && c.untilNext !== null && c.untilNext >= 0 && c.untilNext <= (p.before || 2)
        ? `Your period is expected in about ${c.untilNext} day${c.untilNext === 1 ? "" : "s"} (estimate).` : null;
    }
    case "chores": {
      const o = (D.chores || []).filter((c: any) => diffDays(choreDue(c, T), T) <= 0 && c.lastDone !== T);
      return o.length ? `${o.length} chore${o.length > 1 ? "s" : ""} waiting: ${o.slice(0, 3).map((c: any) => c.name).join(", ")}.` : null;
    }
    case "restock": {
      const names = ((D.groc || []).map((g: any) => String(g.name).toLowerCase()));
      const o = Object.entries(D.buy || {}).filter(([n, b]: any) => diffDays(T, b.last) >= b.every && !names.includes(n)).map((x) => x[0]);
      return o.length ? `Time to restock: ${o.join(", ")}.` : null;
    }
    case "subs": {
      const b = p.before || 3;
      const o = (D.subs || []).filter((x: any) => { const n = diffDays(x.renews, T); return n >= 0 && n <= b; });
      return o.length ? `${o.map((x: any) => `${x.name} (${inr(x.cost)})`).join(", ")} renew${o.length > 1 ? "" : "s"} within ${b} days.` : null;
    }
    case "budget": {
      const ms: Record<string, number> = {};
      (D.expenses || []).filter((x: any) => x.type !== "income" && String(x.date).startsWith(T.slice(0, 7))).forEach((x: any) => (ms[x.cat] = (ms[x.cat] || 0) + x.amount));
      const o = Object.keys(D.budgets || {}).filter((c) => D.budgets[c] && ms[c] >= D.budgets[c] * 0.8);
      return o.length ? `${o.map((c) => `${c} ${Math.round((ms[c] / D.budgets[c]) * 100)}%`).join(", ")} of monthly budget used.` : null;
    }
    case "spendlog": return (D.expenses || []).some((x: any) => x.date === T) ? null : "Anything to log from today’s spending or income?";
    case "weekly": return "Your weekly review is ready — open Home to see how your week went.";
    case "monthly": return "New month — set the dates to Custom on Home to see how last month went.";
  }
  return null;
}
function dueAlerts(D: any, tz: string, now: Date) {
  let L; try { L = localParts(now, tz); } catch (_) { L = localParts(now, "UTC"); }
  const prefs = (D.prefs && D.prefs.alerts) || {}, q = D.prefs && D.prefs.quiet, out: any[] = [];
  for (const a of ALERT_DEFS as any[]) {
    const p = prefs[a.id];
    if (!p || !p.on) continue;
    if (a.dow != null && L.dow !== a.dow) continue;
    if (a.dom && L.dom !== a.dom) continue;
    let times: number[] = [];
    if (a.id === "water") { for (let m = toMin(p.time || a.time); m <= 20 * 60; m += (p.every || 3) * 60) times.push(m); }
    else times = [toMin(p.time || a.time)];
    for (const tm of times) {
      const gap = L.min - tm;
      if (gap < 0 || gap > 2) continue;           // due now (2-minute catch-up window)
      if (inQuiet(q, tm) && a.id !== "bed") continue;
      const body = alertBody(a.id, D, L, p);
      if (!body) continue;
      out.push({ id: a.id, key: `${a.id}|${L.date}|${tm}`, title: `${a.i} ${a.l}`, body });
    }
  }
  return out;
}
// ===== CORE:END

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const jres = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const hdr = (x: Record<string, string> = {}) => ({ apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}), "Content-Type": "application/json", ...x });
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(SB_URL + "/rest/v1" + path, { ...init, headers: hdr((init.headers as Record<string, string>) || {}) });
  const t = await r.text();
  if (!r.ok) throw new Error(`REST ${r.status}: ${t.slice(0, 200)}`);
  try { return t ? JSON.parse(t) : null; } catch (_) { return null; }
}
async function send(sub: any, payload: unknown) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 3600 });
    return true;
  } catch (e: any) {
    if (e && (e.statusCode === 404 || e.statusCode === 410)) await rest(`/push_subscriptions?id=eq.${sub.id}`, { method: "DELETE" }).catch(() => {});
    return false;
  }
}
async function runCron(now: Date) {
  const subs = await rest("/push_subscriptions?select=*");
  if (!subs || !subs.length) return { subs: 0, sent: 0 };
  const ids = [...new Set(subs.map((s: any) => s.user_id))];
  const rows = await rest(`/journals?select=user_id,data&user_id=in.(${ids.join(",")})`);
  const byUser: Record<string, any> = Object.fromEntries((rows || []).map((r: any) => [r.user_id, r.data]));
  let sent = 0;
  for (const s of subs) {
    const D = byUser[s.user_id];
    if (!D) continue;
    for (const a of dueAlerts(D, s.tz || "UTC", now)) {
      const claim = await rest("/push_sent?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ key: `${s.id}|${a.key}` }) });
      if (!claim || !claim.length) continue;     // already sent
      if (await send(s, { title: a.title, body: a.body, tag: a.id })) sent++;
    }
  }
  return { subs: subs.length, sent };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.test) {   // the "Send a test alert" button (needs a signed-in user)
      const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const u = await fetch(SB_URL + "/auth/v1/user", { headers: { apikey: KEY, Authorization: `Bearer ${tok}` } });
      if (!u.ok) return jres({ error: "not signed in" }, 401);
      const user = await u.json();
      const subs = await rest(`/push_subscriptions?select=*&user_id=eq.${user.id}`);
      let sent = 0;
      for (const s of subs || []) if (await send(s, { title: "📓 My Journal", body: "Phone alerts are working 🎉", tag: "test" })) sent++;
      return jres({ sent, total: (subs || []).length });
    }
    if (!CRON_SECRET || (req.headers.get("x-cron-secret") || "") !== CRON_SECRET) return jres({ error: "forbidden" }, 403);
    return jres(await runCron(new Date()));
  } catch (e) {
    return jres({ error: String(e) }, 500);
  }
});
