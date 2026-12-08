// host.js — ตัวควบคุมเกม: จัดทีม สร้างออเดอร์ ตรวจคำตอบ ควบคุมบอท นับเวลา
// ทำงานบนเครื่องที่สร้างห้อง (จอหน้าห้องของครู หรือมือถือของนักเรียนที่สร้างห้อง)
import { fb } from './fb.js';
import * as E from './engine.js';
import { TEAM_THEMES, BOT_NAMES, roleOf, isBot } from './common.js';

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// getRoom: ฟังก์ชันที่คืนข้อมูลห้องล่าสุด · bank: คลังออเดอร์ของครู · saveResults: บันทึกผลเข้ารายงานครูหรือไม่
export function createHost({ code, getRoom, bank = [], uid = null, saveResults = false }) {
  const S = { handled: { serve: {}, gift: {} }, readySince: {}, noted: {}, lastBot: 0, lastLate: 0, ending: false };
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

  async function startGame() {
    const R = getRoom(), m = R.meta;
    const humans = shuffle(Object.entries(R.players || {}).filter(([, p]) => p.online));
    if (!humans.length) return 'ยังไม่มีผู้เล่นเข้าห้อง';
    const size = Number(m.teamSize) || 3;
    const nT = Math.max(1, Math.ceil(humans.length / size));
    const defs = [];
    for (let i = 0; i < nT; i++) defs.push({ members: [] });
    humans.forEach(([sid, p], i) => defs[i % nT].members.push({ sid, name: p.name }));
    return startWith(defs);
  }
  // เริ่มเกมด้วยทีมที่กำหนดไว้แล้ว (ใช้กับนัดในทัวร์นาเมนต์) · ที่นั่งที่ว่างใส่เชฟบอทแทน
  async function startWith(defs) {
    const m = getRoom().meta;
    const size = Number(m.teamSize) || 3;
    const teams = {};
    let b = 0;
    defs.forEach((d, i) => {
      const t = { seats: [], members: {} };
      d.members.forEach((p) => { t.seats.push(p.sid); t.members[p.sid] = { name: p.name, bot: false }; });
      while (t.seats.length < size) { const bid = 'bot' + (++b); t.seats.push(bid); t.members[bid] = { name: BOT_NAMES[(b - 1) % BOT_NAMES.length], bot: true }; }
      const th = TEAM_THEMES[(d.theme ?? i) % TEAM_THEMES.length];
      Object.assign(t, { name: d.name || th.name, color: th.color, emoji: th.emoji, rot: 0, score: 0, served: 0, wrong: 0, hint: { left: 3, idx: 0 }, giftAt: 0, order: makeOrder(m.level, null).order });
      if (d.ref) t.ref = d.ref;
      teams['t' + (i + 1)] = t;
    });
    const nT = defs.length;
    const goal = Number(m.goalSet) || Math.max(3, Math.round(nT * m.minutes * 0.8));
    const now = fb.now();
    S.ending = false; S.handled = { serve: {}, gift: {} };
    await fb.update(roomPath(), { teams, stars: null, events: null, stats: null, 'meta/status': 'playing', 'meta/startAt': now, 'meta/endAt': now + m.minutes * 60000, 'meta/classGoal': goal, 'meta/awards': null });
    return null;
  }

  const allFilled = (o) => Object.values(o.pantry).filter((i) => i.loc?.startsWith('cell:')).length === o.nr * o.nc;
  function headersDone(T) { const o = T.order, h = T.headers || {}; for (let i = 0; i < o.nr; i++) if (!E.parseTerm(h['r' + i])) return false; for (let j = 0; j < o.nc; j++) if (!E.parseTerm(h['c' + j])) return false; return true; }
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
    const r = E.validate(o, T.headers || {}, o.pantry);
    const base = `teams/${tid}/`;
    const ups = { [base + 'serveReq']: null, [base + 'checkedBy']: null };
    inc(`stats/${o.level}/${r.ok ? 'ok' : 'wrong'}`);
    if (r.ok) {
      const pts = 10 + (r.special ? 5 : 0) + (o.gift ? 5 : 0);
      inc(base + 'score', pts);
      if (o.gift && getRoom().teams[o.gift.from]) inc(`teams/${o.gift.from}/score`, 5);
      if (T.checkedBy && !isBot(T.checkedBy)) inc(`stars/${T.checkedBy}/check`);
      // ดาวน้ำใจให้ทุกคนที่ช่วยลากอาหารในจานนี้
      Object.keys(o.movers || {}).forEach((s) => { if (!isBot(s) && (T.seats || []).includes(s)) inc(`stars/${s}/kind`); });
      const { order, giftKey } = makeOrder(getRoom().meta.level, T);
      if (giftKey) ups[base + `giftQueue/${giftKey}`] = null;
      Object.assign(ups, {
        [base + 'served']: (T.served || 0) + 1, [base + 'lastScoreAt']: now,
        [base + 'lastResult']: { ok: true, msg: r.msg, special: !!r.special, gift: !!o.gift, points: pts, orderId: o.id, at: now },
        [base + 'order']: order, [base + 'headers']: null, [base + 'rot']: (T.rot || 0) + 1, [base + 'hint/idx']: 0, [base + 'botNote']: null,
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

  function botTick(tid, T, now) {
    if ((T.lockUntil || 0) > now || !T.order || T.serveReq) return;
    const o = T.order, P = o.pantry, base = `teams/${tid}/`;
    const ups = {};
    const filled = allFilled(o), hdone = headersDone(T);
    if (filled && hdone && !T.checkedBy) S.readySince[tid] = S.readySince[tid] || now; else S.readySince[tid] = 0;
    const humanChecker = (T.seats || []).some((s) => !isBot(s) && roleOf(T, s) !== 'serve');
    let checkerDone = false;
    const hasHuman = (T.seats || []).some((s) => !isBot(s));
    const used = new Set();
    (T.seats || []).filter(isBot).forEach((sid) => {
      const role = roleOf(T, sid);
      if (Math.random() < (hasHuman ? 0.55 : 0.35)) return;
      // บอททุกตัวช่วยลากอาหาร (ช้ากว่าคนเล็กน้อย เพื่อให้นักเรียนได้ลงมือเอง)
      const onCounter = Object.keys(P).filter((k) => P[k].cell && P[k].loc === 'counter' && !used.has(k));
      const onBelt = Object.keys(P).filter((k) => P[k].cell && (P[k].loc || 'pantry') === 'pantry' && !used.has(k));
      if (onCounter.length) {
        const id = onCounter[Math.floor(Math.random() * onCounter.length)]; used.add(id);
        const target = 'cell:' + P[id].cell;
        const occ = Object.keys(P).find((k) => k !== id && P[k].loc === target);
        if (occ && !used.has(occ)) { ups[base + `order/pantry/${occ}/loc`] = 'counter'; used.add(occ); }
        ups[base + `order/pantry/${id}/loc`] = target;
      } else if (onBelt.length) {
        const id = onBelt[Math.floor(Math.random() * onBelt.length)]; used.add(id);
        ups[base + `order/pantry/${id}/loc`] = 'counter';
      }
      if (role === 'serve') {
        const solo = (T.seats || []).length === 1; // ทีม 1 คนไม่มีคนตรวจ เสิร์ฟได้เลย
        if (filled && !hdone) ups[base + 'headers'] = E.solution(o);
        else if (T.checkedBy || (solo && filled && hdone)) ups[base + 'serveReq'] = { by: sid, at: now };
      }
      if (role !== 'serve' && !checkerDone && filled && hdone && !T.checkedBy && S.readySince[tid] && now - S.readySince[tid] > (humanChecker ? 4000 : 1200)) {
        checkerDone = true;
        const r = E.validate(o, T.headers || {}, P);
        const key = JSON.stringify([T.headers, Object.values(P).map((i) => i.loc)]);
        if (r.ok) ups[base + 'checkedBy'] = sid;
        else if (S.noted[tid] !== key) { S.noted[tid] = key; ups[base + 'botNote'] = { at: now, msg: `🤖 ${T.members[sid].name}: ยังไม่ถูกนะ ${r.msg}` }; }
      }
    });
    if (Object.keys(ups).length) fb.update(roomPath(), ups);
  }

  function seatLateJoiners() {
    const R = getRoom(); const teams = R.teams || {};
    const seated = new Set(Object.values(teams).flatMap((t) => t.seats || []));
    const late = Object.entries(R.players || {}).filter(([sid, p]) => p.online && !seated.has(sid));
    if (!late.length) return;
    const T2 = JSON.parse(JSON.stringify(teams));
    late.forEach(([sid, p]) => {
      const humans = (t) => (t.seats || []).filter((s) => !isBot(s)).length;
      const withBot = Object.entries(T2).filter(([, t]) => (t.seats || []).some(isBot)).sort((a, b) => humans(a[1]) - humans(b[1]));
      if (withBot.length) {
        const t = withBot[0][1]; const i = t.seats.findIndex(isBot); delete t.members[t.seats[i]]; t.seats[i] = sid; t.members[sid] = { name: p.name, bot: false };
      } else {
        const t = Object.values(T2).sort((a, b) => a.seats.length - b.seats.length)[0]; t.seats.push(sid); t.members[sid] = { name: p.name, bot: false };
      }
    });
    const ups = {};
    Object.entries(T2).forEach(([tid, t]) => { ups[`teams/${tid}/seats`] = t.seats; ups[`teams/${tid}/members`] = t.members; });
    fb.update(roomPath(), ups);
  }

  async function endGame() {
    if (S.ending) return; S.ending = true;
    const R = getRoom(), m = R.meta;
    const teams = R.teams || {}, stars = R.stars || {};
    const nameOf = (sid) => Object.values(teams).map((t) => t.members?.[sid]?.name).find(Boolean) || R.players?.[sid]?.name || '';
    const top = (f) => { const e = Object.entries(stars).filter(([s, v]) => !isBot(s) && (v[f] || 0) > 0).sort((a, b) => (b[1][f] || 0) - (a[1][f] || 0)); if (!e.length) return ''; const best = e[0][1][f]; return e.filter(([, v]) => v[f] === best).map(([s]) => nameOf(s)).join(', '); };
    const tl = Object.values(teams).sort((a, b) => (b.score || 0) - (a.score || 0));
    const awards = { topTeam: tl.length ? tl.filter((t) => t.score === tl[0].score).map((t) => `${t.emoji} ${t.name}`).join(', ') : '', kind: top('kind'), check: top('check'), praise: top('praise') };
    const total = Object.values(teams).reduce((s, t) => s + (t.served || 0), 0);
    const students = {};
    Object.values(teams).forEach((t) => (t.seats || []).forEach((s) => {
      if (isBot(s)) return;
      students[s] = { name: t.members[s].name, team: t.name, served: t.served || 0, kind: stars[s]?.kind || 0, check: stars[s]?.check || 0, praise: stars[s]?.praise || 0 };
    }));
    const summary = {
      at: m.startAt || fb.now(), code, level: m.level, minutes: m.minutes, className: m.className || '', classGoal: m.classGoal || 0, total, goalReached: total >= (m.classGoal || 0),
      teams: Object.fromEntries(Object.entries(teams).map(([id, t]) => [id, { name: t.name, emoji: t.emoji, score: t.score || 0, served: t.served || 0, wrong: t.wrong || 0, members: (t.seats || []).filter((s) => !isBot(s)).map((s) => t.members[s].name) }])),
      students, stats: R.stats || {}, awards,
    };
    await fb.update(roomPath(), { 'meta/status': 'ended', 'meta/awards': awards, 'meta/endedAt': fb.now() });
    if (saveResults && uid) await fb.set(`results/${uid}/${code}_${summary.at}`, summary);
  }

  function reset() {
    S.ending = false; S.handled = { serve: {}, gift: {} };
    return fb.update(roomPath(), { teams: null, stars: null, events: null, stats: null, 'meta/status': 'lobby', 'meta/awards': null, 'meta/classGoal': null });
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
