// host.js — ตัวควบคุมเกม: จัดผู้เล่น สร้างออเดอร์ ตรวจคำตอบ ควบคุมบอท นับเวลา
// ทำงานบนเครื่องที่สร้างห้อง (จอหน้าห้องของครู หรือมือถือของนักเรียนที่สร้างห้อง)
// เล่นเดี่ยว: ผู้เล่น 1 คน = ครัว 1 ครัว (เก็บใน teams/ เหมือนเดิม แต่มีที่นั่งเดียว) · บอทคู่แข่งก็มีครัวของตัวเอง
import { fb } from './fb.js';
import * as E from './engine.js';
import { TEAM_THEMES, BOT_NAMES, isBot } from './common.js';

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// ระดับเชฟบอท (ผู้จัดทัวร์นาเมนต์เลือกได้ · ห้องทั่วไปใช้ระดับปานกลาง)
// skip = โอกาสที่รอบนั้นยังไม่วางชิ้น (มาก = ช้า) · think = เวลาคิดก่อนเริ่มจานใหม่ · wrong = โอกาสเสิร์ฟผิดต่อจาน
export const BOT_LEVELS = {
  easy: { name: 'ง่าย', skip: 0.78, think: 9000, wrong: 0.25 },   // ช้า และเสิร์ฟผิดบ้าง (ประมาณ 1 ใน 4 จาน)
  normal: { name: 'ปานกลาง', skip: 0.65, think: 6000, wrong: 0 }, // แบบเดิม: วางได้ประมาณ 1 ชิ้นทุก 4 วินาที คิดก่อนเริ่มจานใหม่ประมาณ 6 วินาที
  hard: { name: 'เก่ง', skip: 0.35, think: 3500, wrong: 0 },      // เร็ว และไม่พลาด
};
const botCfg = (R) => BOT_LEVELS[R?.meta?.botLevel] || BOT_LEVELS.normal;

// getRoom: ฟังก์ชันที่คืนข้อมูลห้องล่าสุด · bank: คลังออเดอร์ของครู · saveResults: บันทึกผลเข้ารายงานครูหรือไม่
export function createHost({ code, getRoom, bank = [], uid = null, saveResults = false }) {
  const S = { handled: { serve: {} }, lastBot: 0, lastLate: 0, ending: false, botPlan: {} };
  const roomPath = (p = '') => `rooms/${code}${p ? '/' + p : ''}`;

  function makeOrder(level, T) {
    const mode = getRoom().meta.bankMode || 'off';
    const pool = bank.filter((b) => Number(level) === 5 || Number(b.level) === Number(level));
    if (pool.length && (mode === 'only' || (mode === 'mix' && Math.random() < 0.5))) {
      return { order: E.orderFromBank(pool[Math.floor(Math.random() * pool.length)]) };
    }
    // ไม่ให้ได้โจทย์ซ้ำกับจานก่อนหน้า
    const prev = T?.order ? E.fmtPoly(T.order.target) : '';
    let o = E.genOrder(level);
    for (let i = 0; i < 6 && E.fmtPoly(o.target) === prev; i++) o = E.genOrder(level);
    return { order: o };
  }

  function newKitchen(d, i, m, botNo) {
    const t = { seats: [], members: {} };
    const p = d.members?.[0];
    if (p) { t.seats.push(p.sid); t.members[p.sid] = { name: p.name, bot: false }; }
    else { const bid = 'bot' + botNo; t.seats.push(bid); t.members[bid] = { name: d.name || BOT_NAMES[(botNo - 1) % BOT_NAMES.length], bot: true }; }
    const th = TEAM_THEMES[(d.theme ?? i) % TEAM_THEMES.length];
    const sid = t.seats[0];
    Object.assign(t, { name: d.name || t.members[sid].name, color: th.color, emoji: th.emoji, score: 0, served: 0, wrong: 0, streak: 0, best: 0, order: makeOrder(m.level, null).order, orderAt: fb.now() });
    if (d.ref) t.ref = d.ref;
    return t;
  }

  // เริ่มเกม: ผู้เล่นทุกคนได้ครัวของตัวเอง + บอทคู่แข่งตามที่ตั้งไว้ (meta.bots)
  async function startGame() {
    const R = getRoom(), m = R.meta;
    const humans = shuffle(Object.entries(R.players || {}).filter(([, p]) => p.online));
    if (!humans.length) return 'ยังไม่มีผู้เล่นเข้าห้อง';
    const defs = humans.map(([sid, p]) => ({ members: [{ sid, name: p.name }] }));
    for (let b = 0; b < (Number(m.bots) || 0); b++) defs.push({ members: [] });
    return startWith(defs);
  }
  // เริ่มเกมด้วยรายชื่อที่กำหนดไว้แล้ว (ใช้กับนัดในทัวร์นาเมนต์) · ไม่มีผู้เล่น = เชฟบอท
  async function startWith(defs) {
    const m = getRoom().meta;
    const teams = {};
    let b = 0;
    defs.forEach((d, i) => { const bot = !d.members?.length; teams['t' + (i + 1)] = newKitchen(d, i, m, bot ? ++b : 0); });
    const now = fb.now();
    S.ending = false; S.handled = { serve: {} };
    await fb.update(roomPath(), { teams, stars: null, events: null, stats: null, 'meta/status': 'playing', 'meta/startAt': now, 'meta/endAt': now + m.minutes * 60000, 'meta/awards': null, 'meta/paused': null, 'meta/pausedAt': null });
    return null;
  }

  const inc = (p, n = 1) => fb.tx(roomPath(p), (v) => (v || 0) + n);

  function hostTick() {
    const R = getRoom(); if (!R || R.meta.status !== 'playing') return;
    if (R.meta.paused) return; // หยุดเกมชั่วคราว: ไม่นับเวลา บอทไม่เล่น
    const now = fb.now();
    if (now >= R.meta.endAt) return endGame();
    Object.entries(R.teams || {}).forEach(([tid, T]) => processServe(tid, T, now));
    if (now - S.lastBot > 1500) { S.lastBot = now; Object.entries(R.teams || {}).forEach(([tid, T]) => botTick(tid, T, now)); }
    if (now - S.lastLate > 2500) { S.lastLate = now; seatLateJoiners(); }
  }

  // ตรวจจานที่เสิร์ฟ: ถูกหรือผิดก็ได้ลูกค้าคนใหม่และโจทย์ใหม่ทันที (ตอบผิดไม่ได้คะแนน ไม่ต้องพัก)
  function processServe(tid, T, now) {
    const req = T.serveReq;
    if (!req || S.handled.serve[tid] === req.at) return;
    S.handled.serve[tid] = req.at;
    const o = T.order;
    const r = E.validate(o);
    const base = `teams/${tid}/`;
    const ups = { [base + 'serveReq']: null };
    inc(`stats/${o.level}/${r.ok ? 'ok' : 'wrong'}`);
    const { order } = makeOrder(getRoom().meta.level, T);
    Object.assign(ups, { [base + 'order']: order, [base + 'orderAt']: now });
    if (r.ok) {
      const pts = 10 + (r.special ? 5 : 0);
      const streak = (T.streak || 0) + 1;
      inc(base + 'score', pts);
      Object.assign(ups, {
        [base + 'served']: (T.served || 0) + 1, [base + 'lastScoreAt']: now,
        [base + 'streak']: streak, [base + 'best']: Math.max(T.best || 0, streak),
        [base + 'lastResult']: { ok: true, msg: r.msg, special: !!r.special, points: pts, orderId: o.id, reqAt: req.at, at: now },
      });
      fb.push(roomPath('events'), { type: 'serve', team: tid, teamName: T.name, answer: r.answer, special: !!r.special, menu: o.menu || '', menuType: o.menuType || '', at: now });
    } else {
      inc(`stats/${o.level}/err_${r.err}`);
      Object.assign(ups, {
        [base + 'wrong']: (T.wrong || 0) + 1, [base + 'streak']: 0,
        [base + 'lastResult']: { ok: false, msg: r.msg, err: r.err, orderId: o.id, reqAt: req.at, at: now },
      });
      fb.push(roomPath('events'), { type: 'wrong', team: tid, teamName: T.name, at: now });
    }
    fb.update(roomPath(), ups);
  }

  // บอทคู่แข่ง: หยิบชิ้นที่ถูกไปเติมในช่องทีละชิ้น เติมครบแล้วกดเสิร์ฟ
  // ระดับง่าย: บางจานตั้งใจเสิร์ฟผิด โดยเอาตัวหลอกใส่แทนชิ้นที่ถูก 1 ช่องก่อนเสิร์ฟ
  function botTick(tid, T, now) {
    const sid = (T.seats || [])[0];
    if (!isBot(sid) || !T.order || T.serveReq) return;
    const cfg = botCfg(getRoom());
    if (now - (T.orderAt || 0) < cfg.think || Math.random() < cfg.skip) return;
    const o = T.order, P = o.pantry, base = `teams/${tid}/`;
    const okey = (T.orderAt || 0) + ':' + E.fmtPoly(o.target);
    let plan = S.botPlan[tid];
    if (!plan || plan.key !== okey) plan = S.botPlan[tid] = { key: okey, wrong: Math.random() < cfg.wrong, done: false };
    if (E.allFilled(o)) {
      if (plan.wrong && !plan.done) {
        plan.done = true;
        const ups = botMistake(o, base);
        if (ups) { fb.update(roomPath(), ups); return; }
      }
      fb.update(roomPath(), { [base + 'serveReq']: { by: sid, at: now } }); return;
    }
    if (plan.done) return; // วางตัวหลอกไปแล้ว รอให้ครบแล้วเสิร์ฟ
    const todo = Object.keys(P).filter((k) => P[k].slot && P[k].loc !== 'slot:' + P[k].slot);
    if (!todo.length) return;
    const id = todo[Math.floor(Math.random() * todo.length)];
    const target = 'slot:' + P[id].slot;
    const ups = { [base + `order/pantry/${id}/loc`]: target };
    const occ = Object.keys(P).find((k) => k !== id && P[k].loc === target);
    if (occ) ups[base + `order/pantry/${occ}/loc`] = 'pantry';
    fb.update(roomPath(), ups);
  }

  // หาตัวหลอกที่ใส่แทนแล้วคำตอบผิดจริง (ไม่มีก็เสิร์ฟถูกตามปกติ)
  function botMistake(o, base) {
    const P = o.pantry;
    const decoys = shuffle(Object.keys(P).filter((k) => !P[k].slot && P[k].loc === 'pantry'));
    for (const d of decoys) {
      const kind = P[d].t;
      const slots = shuffle(Object.keys(P).filter((k) => P[k].slot && P[k].t === kind && P[k].loc === 'slot:' + P[k].slot));
      for (const k of slots) {
        const target = P[k].loc;
        const test = { ...o, pantry: { ...P, [d]: { ...P[d], loc: target }, [k]: { ...P[k], loc: 'pantry' } } };
        if (E.allFilled(test) && !E.validate(test).ok) return { [base + `order/pantry/${d}/loc`]: target, [base + `order/pantry/${k}/loc`]: 'pantry' };
      }
    }
    return null;
  }

  // คนที่เข้าห้องหลังเริ่มเกม ได้ครัวของตัวเองทันที
  function seatLateJoiners() {
    const R = getRoom(); const teams = R.teams || {};
    const seated = new Set(Object.values(teams).flatMap((t) => t.seats || []));
    const late = Object.entries(R.players || {}).filter(([sid, p]) => p.online && !seated.has(sid));
    if (!late.length) return;
    const ups = {};
    let n = Object.keys(teams).length;
    late.forEach(([sid, p]) => {
      let id; do { n += 1; id = 't' + n; } while (teams[id]);
      ups[`teams/${id}`] = newKitchen({ members: [{ sid, name: p.name }] }, n - 1, R.meta, 0);
    });
    fb.update(roomPath(), ups);
  }

  async function endGame() {
    if (S.ending) return; S.ending = true;
    const R = getRoom(), m = R.meta;
    const teams = R.teams || {};
    const human = (t) => !(t.seats || []).every(isBot);
    const acc = (t) => ((t.served || 0) + (t.wrong || 0) ? (t.served || 0) / ((t.served || 0) + (t.wrong || 0)) : 0);
    const names = (arr) => arr.map((t) => `${t.emoji} ${t.name}`).join(', ');
    const tl = Object.values(teams).sort((a, b) => (b.score || 0) - (a.score || 0));
    // รางวัล: คะแนนสูงสุด · แม่นยำที่สุด (สัดส่วนถูก ต้องเสิร์ฟถูกอย่างน้อย 1 จาน) · ถูกติดกันมากสุด (เฉพาะผู้เล่นที่เป็นคน)
    const hs = Object.values(teams).filter((t) => human(t) && (t.served || 0) > 0);
    const bestAcc = hs.length ? Math.max(...hs.map(acc)) : 0;
    const accTop = hs.filter((t) => acc(t) === bestAcc);
    const accMax = accTop.length ? Math.max(...accTop.map((t) => t.served || 0)) : 0;
    const bestStreak = hs.length ? Math.max(...hs.map((t) => t.best || 0)) : 0;
    const awards = {
      top: tl.length ? names(tl.filter((t) => t.score === tl[0].score)) : '',
      accurate: accTop.length ? `${names(accTop.filter((t) => (t.served || 0) === accMax))} (${Math.round(bestAcc * 100)}%)` : '',
      streak: bestStreak > 0 ? `${names(hs.filter((t) => (t.best || 0) === bestStreak))} (${bestStreak} จาน)` : '',
    };
    const total = Object.values(teams).reduce((s, t) => s + (t.served || 0), 0);
    const students = {};
    Object.values(teams).forEach((t) => (t.seats || []).forEach((s) => {
      if (isBot(s)) return;
      students[s] = { name: t.members[s].name, served: t.served || 0, wrong: t.wrong || 0, score: t.score || 0, best: t.best || 0, acc: Math.round(acc(t) * 100) };
    }));
    const summary = {
      at: m.startAt || fb.now(), code, level: m.level, minutes: m.minutes, className: m.className || '', total, solo: true,
      teams: Object.fromEntries(Object.entries(teams).map(([id, t]) => [id, { name: t.name, emoji: t.emoji, score: t.score || 0, served: t.served || 0, wrong: t.wrong || 0, bot: !human(t) }])),
      students, stats: R.stats || {}, awards,
    };
    await fb.update(roomPath(), { 'meta/status': 'ended', 'meta/awards': awards, 'meta/endedAt': fb.now() });
    if (saveResults && uid) await fb.set(`results/${uid}/${code}_${summary.at}`, summary);
  }

  function reset() {
    S.ending = false; S.handled = { serve: {} };
    return fb.update(roomPath(), { teams: null, stars: null, events: null, stats: null, 'meta/status': 'lobby', 'meta/awards': null, 'meta/paused': null, 'meta/pausedAt': null });
  }
  // หยุดเกมชั่วคราว (ใช้ในโหมดฝึกกับบอท): เวลาที่หยุดไปจะถูกบวกคืนให้ตอนเล่นต่อ
  function pause() {
    const R = getRoom(); if (!R || R.meta.status !== 'playing' || R.meta.paused) return;
    return fb.update(roomPath(), { 'meta/paused': true, 'meta/pausedAt': fb.now() });
  }
  function resume() {
    const R = getRoom(); if (!R || !R.meta.paused) return;
    const gap = Math.max(0, fb.now() - (R.meta.pausedAt || fb.now()));
    const ups = { 'meta/paused': null, 'meta/pausedAt': null, 'meta/endAt': (R.meta.endAt || 0) + gap };
    // บอทเริ่มคิดจานเดิมต่อจากตอนหยุด ไม่ได้เปรียบจากเวลาที่หยุดไป
    Object.entries(R.teams || {}).forEach(([tid, T]) => { if (T.orderAt) ups[`teams/${tid}/orderAt`] = T.orderAt + gap; });
    return fb.update(roomPath(), ups);
  }

  let timer = null;
  return {
    start: startGame,
    startWith,
    end: endGame,
    reset,
    pause,
    resume,
    run() { if (!timer) timer = setInterval(hostTick, 400); },
    stop() { clearInterval(timer); timer = null; },
  };
}
