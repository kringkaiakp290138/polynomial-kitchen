// host.js — ตัวควบคุมเกม: จัดผู้เล่น สร้างออเดอร์ ตรวจคำตอบ ควบคุมบอท นับเวลา
// ทำงานบนเครื่องที่สร้างห้อง (จอหน้าห้องของครู หรือมือถือของนักเรียนที่สร้างห้อง)
// เล่นเดี่ยว: ผู้เล่น 1 คน = ครัว 1 ครัว (เก็บใน teams/ เหมือนเดิม แต่มีที่นั่งเดียว) · บอทคู่แข่งก็มีครัวของตัวเอง
import { fb } from './fb.js';
import * as E from './engine.js';
import { TEAM_THEMES, BOT_NAMES, isBot } from './common.js';

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// ความเร็วบอท: วางได้ประมาณ 1 ชิ้นทุก 4 วินาที และคิดก่อนเริ่มจานใหม่ประมาณ 6 วินาที
const BOT_SKIP = 0.65, BOT_THINK = 6000;

// getRoom: ฟังก์ชันที่คืนข้อมูลห้องล่าสุด · bank: คลังออเดอร์ของครู · saveResults: บันทึกผลเข้ารายงานครูหรือไม่
export function createHost({ code, getRoom, bank = [], uid = null, saveResults = false }) {
  const S = { handled: { serve: {}, gift: {} }, lastBot: 0, lastLate: 0, ending: false };
  const roomPath = (p = '') => `rooms/${code}${p ? '/' + p : ''}`;

  function makeOrder(level, T) {
    // ออเดอร์ของขวัญมาก่อน
    const q = Object.entries(T?.giftQueue || {}).sort((a, b) => a[1].at - b[1].at);
    if (q.length) {
      const [k, g] = q[0];
      const a1 = g.f1[0], b1 = g.f1[1], a2 = g.f2[0], b2 = g.f2[1];
      const lv = a1 === a2 && Math.abs(b1) === Math.abs(b2) ? 4 : a1 * a2 === 1 ? 2 : 3;
      return { order: E.orderFromFactors(a1, b1, a2, b2, lv, { gift: { from: g.from, fromName: g.fromName } }), giftKey: k };
    }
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
    Object.assign(t, { name: d.name || t.members[sid].name, color: th.color, emoji: th.emoji, score: 0, served: 0, wrong: 0, giftAt: 0, order: makeOrder(m.level, null).order, orderAt: fb.now() });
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
    S.ending = false; S.handled = { serve: {}, gift: {} };
    await fb.update(roomPath(), { teams, stars: null, events: null, stats: null, 'meta/status': 'playing', 'meta/startAt': now, 'meta/endAt': now + m.minutes * 60000, 'meta/awards': null });
    return null;
  }

  const inc = (p, n = 1) => fb.tx(roomPath(p), (v) => (v || 0) + n);

  function hostTick() {
    const R = getRoom(); if (!R || R.meta.status !== 'playing') return;
    const now = fb.now();
    if (now >= R.meta.endAt) return endGame();
    Object.entries(R.teams || {}).forEach(([tid, T]) => { processServe(tid, T, now); processGift(tid, T, now); });
    if (now - S.lastBot > 1500) { S.lastBot = now; Object.entries(R.teams || {}).forEach(([tid, T]) => botTick(tid, T, now)); }
    if (now - S.lastLate > 2500) { S.lastLate = now; seatLateJoiners(); }
  }

  function processServe(tid, T, now) {
    const req = T.serveReq;
    if (!req || S.handled.serve[tid] === req.at) return;
    S.handled.serve[tid] = req.at;
    const o = T.order;
    const r = E.validate(o);
    const base = `teams/${tid}/`;
    const ups = { [base + 'serveReq']: null };
    inc(`stats/${o.level}/${r.ok ? 'ok' : 'wrong'}`);
    if (r.ok) {
      const pts = 10 + (r.special ? 5 : 0) + (o.gift ? 5 : 0);
      inc(base + 'score', pts);
      if (o.gift && getRoom().teams[o.gift.from]) inc(`teams/${o.gift.from}/score`, 5);
      const { order, giftKey } = makeOrder(getRoom().meta.level, T);
      if (giftKey) ups[base + `giftQueue/${giftKey}`] = null;
      Object.assign(ups, {
        [base + 'served']: (T.served || 0) + 1, [base + 'lastScoreAt']: now,
        [base + 'lastResult']: { ok: true, msg: r.msg, special: !!r.special, gift: !!o.gift, points: pts, orderId: o.id, at: now },
        [base + 'order']: order, [base + 'orderAt']: now,
      });
      fb.push(roomPath('events'), { type: 'serve', team: tid, teamName: T.name, answer: r.answer, special: !!r.special, gift: !!o.gift, menu: o.menu || '', menuType: o.menuType || '', at: now });
    } else {
      inc(`stats/${o.level}/err_${r.err}`);
      Object.assign(ups, {
        [base + 'wrong']: (T.wrong || 0) + 1, [base + 'lockUntil']: now + 10000,
        [base + 'lastResult']: { ok: false, msg: r.msg, err: r.err, at: now },
      });
      fb.push(roomPath('events'), { type: 'wrong', team: tid, teamName: T.name, at: now });
    }
    fb.update(roomPath(), ups);
  }

  function processGift(tid, T, now) {
    const req = T.giftReq;
    if (!req || S.handled.gift[tid] === req.at) return;
    S.handled.gift[tid] = req.at;
    const base = `teams/${tid}/`;
    const ups = { [base + 'giftReq']: null };
    const to = getRoom().teams[req.to];
    const prod = E.productOf(req.f1, req.f2);
    const label = E.factorLabel(req.f1) + E.factorLabel(req.f2);
    const ok = to && req.to !== tid && prod.every((v, i) => v === Number(req.ans?.[i]));
    if (ok) {
      ups[`teams/${req.to}/giftQueue/${rid()}`] = { from: tid, fromName: T.name, f1: req.f1, f2: req.f2, at: now };
      ups[base + 'giftAt'] = now;
      ups[base + 'giftResult'] = { ok: true, msg: `🎁 ส่ง ${label} = ${E.fmtPoly(prod)} ให้${to.name}แล้ว`, at: now };
      if (!isBot(req.by)) inc(`stars/${req.by}/kind`);
      fb.push(roomPath('events'), { type: 'giftIn', from: tid, fromName: T.name, to: req.to, toName: to.name, at: now });
    } else {
      ups[base + 'giftResult'] = { ok: false, msg: `ผลคูณยังไม่ถูก ${label} ไม่เท่ากับ ${E.fmtPoly(req.ans || [0, 0, 0])} ลองคูณใหม่นะ`, at: now };
    }
    fb.update(roomPath(), ups);
  }

  // บอทคู่แข่ง: หยิบชิ้นที่ถูกไปเติมในช่องทีละชิ้น เติมครบแล้วกดเสิร์ฟ
  function botTick(tid, T, now) {
    const sid = (T.seats || [])[0];
    if (!isBot(sid) || (T.lockUntil || 0) > now || !T.order || T.serveReq) return;
    if (now - (T.orderAt || 0) < BOT_THINK || Math.random() < BOT_SKIP) return;
    const o = T.order, P = o.pantry, base = `teams/${tid}/`;
    if (E.allFilled(o)) { fb.update(roomPath(), { [base + 'serveReq']: { by: sid, at: now } }); return; }
    const todo = Object.keys(P).filter((k) => P[k].slot && P[k].loc !== 'slot:' + P[k].slot);
    if (!todo.length) return;
    const id = todo[Math.floor(Math.random() * todo.length)];
    const target = 'slot:' + P[id].slot;
    const ups = { [base + `order/pantry/${id}/loc`]: target };
    const occ = Object.keys(P).find((k) => k !== id && P[k].loc === target);
    if (occ) ups[base + `order/pantry/${occ}/loc`] = 'pantry';
    fb.update(roomPath(), ups);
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
    const teams = R.teams || {}, stars = R.stars || {};
    const nameOf = (sid) => Object.values(teams).map((t) => t.members?.[sid]?.name).find(Boolean) || R.players?.[sid]?.name || '';
    const best = (f) => { const e = Object.entries(stars).filter(([s, v]) => !isBot(s) && (v[f] || 0) > 0).sort((a, b) => (b[1][f] || 0) - (a[1][f] || 0)); if (!e.length) return ''; const v = e[0][1][f]; return e.filter(([, x]) => x[f] === v).map(([s]) => nameOf(s)).join(', '); };
    const tl = Object.values(teams).sort((a, b) => (b.score || 0) - (a.score || 0));
    const awards = { top: tl.length ? tl.filter((t) => t.score === tl[0].score).map((t) => `${t.emoji} ${t.name}`).join(', ') : '', kind: best('kind'), praise: best('praise') };
    const total = Object.values(teams).reduce((s, t) => s + (t.served || 0), 0);
    const students = {};
    Object.values(teams).forEach((t) => (t.seats || []).forEach((s) => {
      if (isBot(s)) return;
      students[s] = { name: t.members[s].name, served: t.served || 0, wrong: t.wrong || 0, score: t.score || 0, kind: stars[s]?.kind || 0, praise: stars[s]?.praise || 0 };
    }));
    const summary = {
      at: m.startAt || fb.now(), code, level: m.level, minutes: m.minutes, className: m.className || '', total, solo: true,
      teams: Object.fromEntries(Object.entries(teams).map(([id, t]) => [id, { name: t.name, emoji: t.emoji, score: t.score || 0, served: t.served || 0, wrong: t.wrong || 0, bot: (t.seats || []).every(isBot) }])),
      students, stats: R.stats || {}, awards,
    };
    await fb.update(roomPath(), { 'meta/status': 'ended', 'meta/awards': awards, 'meta/endedAt': fb.now() });
    if (saveResults && uid) await fb.set(`results/${uid}/${code}_${summary.at}`, summary);
  }

  function reset() {
    S.ending = false; S.handled = { serve: {}, gift: {} };
    return fb.update(roomPath(), { teams: null, stars: null, events: null, stats: null, 'meta/status': 'lobby', 'meta/awards': null });
  }

  let timer = null;
  return {
    start: startGame,
    startWith,
    end: endGame,
    reset,
    run() { if (!timer) timer = setInterval(hostTick, 400); },
    stop() { clearInterval(timer); timer = null; },
  };
}
