// tourney.js — ทัวร์นาเมนต์ครัวพหุนาม
// 1) จัดตาราง: ลีกฤดูกาล (พบกันหมด นัดเดียว ไม่มีเหย้าเยือน) / แบ่งกลุ่ม + น็อกเอาต์ / แพ้คัดออก
// 2) ตารางคะแนน และสายการแข่งขัน
// 3) ตัวควบคุมทัวร์นาเมนต์ (ทำงานบนเครื่องผู้จัด): นับถอยหลัง สร้างห้องทุกคู่ในนัดเดียวกันและเริ่มพร้อมกัน เก็บผล
import { fb } from './fb.js';
import { TEAM_THEMES, esc } from './common.js';
import { createHost } from './host.js';

export const BYE = '__bye';
export const GROUP_NAMES = 'ABCDEFGH'.split('');
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- จัดตาราง ----------
// วิธีหมุนวงกลม: ทุกคนพบกันครั้งเดียว ทุกคู่ในนัดเดียวกันแข่งพร้อมกัน (จำนวนคี่ = มีคนพัก 1 คนต่อนัด)
export function roundRobin(ids) {
  const arr = ids.slice(); if (arr.length % 2) arr.push(BYE);
  const n = arr.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; pairs.push(r % 2 && i === 0 ? [b, a] : [a, b]); }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  return rounds;
}
function toRound(pairs, extra) {
  const matches = [], byes = [];
  pairs.forEach(([a, b, g]) => {
    if (a === BYE || b === BYE) byes.push(a === BYE ? b : a);
    else matches.push({ a, b, ...(g ? { group: g } : {}), status: 'waiting', sa: 0, sb: 0 });
  });
  return { ...extra, status: 'waiting', matches, ...(byes.length ? { byes } : {}) };
}
// ชื่อรูปแบบการแข่งขัน
export const FORMAT_NAMES = { league: 'ลีกฤดูกาล (พบกันหมด)', cup: 'แบ่งกลุ่ม + น็อกเอาต์', knockout: 'แพ้คัดออก' };
// เพิ่มเชฟบอท 1 คนลงในรายชื่อ (ใช้ตอนเติมให้ครบ และตอนจำนวนคนในรอบแพ้คัดออกเป็นเลขคี่)
export function newBot(teams) {
  let k = 1; while (teams['bot' + k]) k++;
  const used = new Set(Object.values(teams).map((t) => t.theme));
  let th = 0; while (used.has(th)) th++;
  return ['bot' + k, { name: `เชฟบอท ${k}`, theme: th, emoji: TEAM_THEMES[th % TEAM_THEMES.length].emoji, bot: true, createdAt: fb.now() }];
}
// จับคู่ตามลำดับ (คนที่ 1 พบคนที่ 2, 3 พบ 4, ...)
const inPairs = (ids) => { const out = []; for (let i = 0; i < ids.length; i += 2) out.push([ids[i], ids[i + 1]]); return out; };
export function koName(n) { return n === 1 ? 'รอบชิงชนะเลิศ' : n === 2 ? 'รอบรองชนะเลิศ' : n === 4 ? 'รอบก่อนรองชนะเลิศ' : `รอบ ${n * 2} คน`; }

// groupBots: เชฟบอทที่เติมกลุ่มละ 1 ตัว (แบบแบ่งกลุ่ม กลุ่มละ 3 คน) ให้ไม่มีใครต้องพัก
export function buildSchedule(meta, teamIds, groupBots = []) {
  const ids = shuffle(teamIds.slice());
  // แพ้คัดออก: สุ่มจับคู่รอบแรก (จำนวนคนต้องเป็นเลขคู่ ระบบเติมบอทให้ก่อนแล้ว)
  if (meta.format === 'knockout') {
    const pairs = inPairs(ids);
    return { rounds: [toRound(pairs, { name: koName(pairs.length), stage: 'ko' })], current: 0 };
  }
  if (meta.format === 'league') {
    return { rounds: roundRobin(ids).map((pairs, i) => toRound(pairs, { name: `นัดที่ ${i + 1}`, stage: 'league' })), current: 0 };
  }
  const G = Number(meta.groups), per = Number(meta.perGroup);
  const groups = {};
  for (let g = 0; g < G; g++) groups[GROUP_NAMES[g]] = [...ids.slice(g * per, g * per + per), ...(groupBots[g] ? [groupBots[g]] : [])];
  const perGroupRounds = Object.entries(groups).map(([g, list]) => roundRobin(list).map((pairs) => pairs.map(([a, b]) => [a, b, g])));
  const n = perGroupRounds[0].length;
  const rounds = [];
  for (let r = 0; r < n; r++) rounds.push(toRound(perGroupRounds.flatMap((gr) => gr[r]), { name: `รอบแบ่งกลุ่ม นัดที่ ${r + 1}`, stage: 'group' }));
  return { rounds, current: 0, groups };
}

// ---------- ตารางคะแนน (ชนะ 3 เสมอ 1 แพ้ 0) ----------
export function standings(T, ids) {
  const rows = {};
  ids.forEach((id) => { rows[id] = { id, P: 0, W: 0, D: 0, L: 0, F: 0, A: 0, Pts: 0 }; });
  (T.schedule?.rounds || []).forEach((r) => {
    if (r.stage === 'ko') return;
    (r.matches || []).forEach((m) => {
      if (m.status !== 'done' || !rows[m.a] || !rows[m.b]) return;
      const A = rows[m.a], B = rows[m.b];
      A.P++; B.P++; A.F += m.sa; A.A += m.sb; B.F += m.sb; B.A += m.sa;
      if (m.sa > m.sb) { A.W++; B.L++; A.Pts += 3; } else if (m.sa < m.sb) { B.W++; A.L++; B.Pts += 3; } else { A.D++; B.D++; A.Pts++; B.Pts++; }
    });
  });
  const name = (id) => T.teams?.[id]?.name || '';
  return Object.values(rows).map((r) => ({ ...r, GD: r.F - r.A }))
    .sort((x, y) => y.Pts - x.Pts || y.GD - x.GD || y.F - x.F || name(x.id).localeCompare(name(y.id), 'th'));
}
// รอบน็อกเอาต์แรก: แชมป์กลุ่มพบรองแชมป์กลุ่มอื่น (แชมป์กลุ่ม A กับ B อยู่คนละสาย)
export function firstKo(T) {
  const groups = T.schedule.groups;
  const keys = Object.keys(groups).sort();
  const W = [], R = [];
  keys.forEach((g) => { const st = standings(T, groups[g]); W.push(st[0].id); R.push(st[1].id); });
  if (keys.length === 1) return [[W[0], R[0]]];
  const top = [], bottom = [];
  for (let g = 0; g < keys.length; g += 2) { top.push([W[g], R[g + 1]]); bottom.push([W[g + 1], R[g]]); }
  return [...top, ...bottom];
}

// ---------- แสดงผล (HTML) ----------
export function teamLabel(T, id) { const t = T.teams?.[id]; return t ? `${t.emoji || ''} ${esc(t.name)}` : '—'; }
export function tableHtml(T, rows, { highlight = null, qualify = 0 } = {}) {
  return `<table class="tt"><tr><th>#</th><th>ผู้เล่น</th><th>แข่ง</th><th>ชนะ</th><th>เสมอ</th><th>แพ้</th><th>ได้</th><th>เสีย</th><th>+/−</th><th>แต้ม</th></tr>${
    rows.map((r, i) => `<tr class="${r.id === highlight ? 'me' : ''} ${i < qualify ? 'q' : ''}"><td>${i + 1}</td><td class="tn">${teamLabel(T, r.id)}</td><td>${r.P}</td><td>${r.W}</td><td>${r.D}</td><td>${r.L}</td><td>${r.F}</td><td>${r.A}</td><td>${r.GD > 0 ? '+' : ''}${r.GD}</td><td><b>${r.Pts}</b></td></tr>`).join('')
  }</table>`;
}
export function matchHtml(T, m, live, { highlight = null, watch = false, idx = 0 } = {}) {
  const sa = live?.sa ?? m.sa, sb = live?.sb ?? m.sb;
  const st = m.status === 'done' ? 'จบแล้ว' : m.status === 'playing' ? '🔴 กำลังแข่ง' : 'รอเริ่ม';
  const win = m.status === 'done' ? m.winner : null;
  const mine = highlight && (m.a === highlight || m.b === highlight);
  return `<div class="mc ${mine ? 'me' : ''} ${m.status}">
    ${m.group ? `<span class="grp">กลุ่ม ${m.group}</span>` : m.label ? `<span class="grp">${esc(m.label)}</span>` : ''}
    <div class="mt ${win === m.a ? 'w' : ''}"><span>${teamLabel(T, m.a)}</span><b>${m.status === 'waiting' ? '-' : sa}</b></div>
    <div class="mt ${win === m.b ? 'w' : ''}"><span>${teamLabel(T, m.b)}</span><b>${m.status === 'waiting' ? '-' : sb}</b></div>
    <div class="ms">${st}${m.tb ? ` · ${esc(m.tb)}` : ''}${watch && m.room && m.status !== 'waiting' ? ` · <button class="btn small blue" data-watch="${idx}">👀 ชม</button>` : ''}</div>
  </div>`;
}

// ---------- ตัวควบคุม (เครื่องผู้จัด) ----------
export function createTourHost({ code, getT, uid, saveResults = false }) {
  const tp = (p = '') => `tournaments/${code}${p ? '/' + p : ''}`;
  const rooms = {}; // roomCode -> { R, host, unsub }
  let busy = false;

  async function newCode() {
    for (let i = 0; i < 30; i++) {
      const c = String(10000 + Math.floor(Math.random() * 90000));
      if (!(await fb.get(`rooms/${c}/meta`)) && !(await fb.get(`tournaments/${c}/meta`))) return c;
    }
    throw new Error('สร้างรหัสห้องไม่สำเร็จ');
  }
  function watchRoom(rc) {
    if (rooms[rc]) return rooms[rc];
    const w = { R: null };
    w.unsub = fb.on(`rooms/${rc}`, (R) => { w.R = R; });
    w.host = createHost({ code: rc, getRoom: () => w.R, uid, saveResults });
    w.host.run();
    rooms[rc] = w;
    return w;
  }
  function dropRoom(rc) { const w = rooms[rc]; if (!w) return; w.host.stop(); w.unsub?.(); delete rooms[rc]; }

  // เติมเชฟบอทให้ครบจำนวน แล้วจัดตาราง
  async function schedule({ fillBots = false } = {}) {
    const T = getT(), m = T.meta;
    const teams = { ...(T.teams || {}) };
    const addBot = async () => { const [id, t] = newBot(teams); teams[id] = t; await fb.set(tp('teams/' + id), t); return id; };
    if (fillBots) while (Object.keys(teams).length < m.numTeams) await addBot();
    if (Object.keys(teams).length < 2) return 'ต้องมีผู้เล่นอย่างน้อย 2 คน';
    if (m.format === 'cup' && Object.keys(teams).length !== m.numTeams) return `แบบแบ่งกลุ่มต้องมีผู้เล่นครบ ${m.numTeams} คน`;
    const ids = Object.keys(teams);
    // จำนวนคนเป็นเลขคี่: เติมเชฟบอท 1 คนให้จับคู่ลงตัว ไม่มีใครต้องพัก
    // (ลีกฤดูกาลและแพ้คัดออก: เติม 1 ตัว · แบ่งกลุ่ม กลุ่มละ 3 คน: เติมกลุ่มละ 1 ตัว)
    const groupBots = [];
    if (m.format === 'cup') {
      if (Number(m.perGroup) % 2) for (let g = 0; g < Number(m.groups); g++) groupBots.push(await addBot());
    } else if (ids.length % 2) ids.push(await addBot());
    const sch = buildSchedule(m, ids, groupBots);
    sch.rounds[0].status = 'countdown';
    sch.rounds[0].startAt = fb.now() + (m.breakSec || 30) * 1000;
    await fb.update(tp(), { schedule: sch, 'meta/status': 'running', 'meta/paused': false });
    return null;
  }

  async function prepareRound(ri, round) {
    const T = getT(), m = T.meta;
    const ups = {};
    for (let mi = 0; mi < (round.matches || []).length; mi++) {
      const mt = round.matches[mi];
      if (mt.room) { watchRoom(mt.room); continue; }
      const rc = await newCode();
      await fb.set(`rooms/${rc}/meta`, {
        owner: uid, kind: 'match', tour: code, round: ri, match: mi, createdAt: fb.now(), level: m.level, minutes: m.minutes, teamSize: 1, bots: 0, botLevel: m.botLevel || 'normal',
        bankMode: 'off', className: `🏆 ${m.name} · ${round.name}`, creatorName: m.organizerName || '', status: 'lobby',
      });
      ups[`schedule/rounds/${ri}/matches/${mi}/room`] = rc;
      watchRoom(rc);
    }
    if (Object.keys(ups).length) await fb.update(tp(), ups);
  }
  async function startRound(ri, round) {
    const T = getT();
    const ups = { [`schedule/rounds/${ri}/status`]: 'playing' };
    for (let mi = 0; mi < round.matches.length; mi++) {
      const mt = round.matches[mi]; const w = rooms[mt.room];
      if (!w?.R?.meta) return; // รอข้อมูลห้องโหลดก่อน
    }
    for (let mi = 0; mi < round.matches.length; mi++) {
      const mt = round.matches[mi]; const w = rooms[mt.room];
      const def = (id, ref) => { const t = T.teams[id]; return { name: t.name, theme: t.theme, ref, members: Object.entries(t.members || {}).map(([sid, p]) => ({ sid, name: p.name })) }; };
      if (w.R.meta.status === 'lobby') await w.host.startWith([def(mt.a, 'a'), def(mt.b, 'b')]);
      ups[`schedule/rounds/${ri}/matches/${mi}/status`] = 'playing';
    }
    await fb.update(tp(), ups);
  }
  // ตัดสินผล: คะแนนมากกว่าชนะ · น็อกเอาต์ถ้าเท่ากัน ดูจานที่เสิร์ฟ → เสิร์ฟผิดน้อยกว่า → ทำคะแนนถึงก่อน → จับสลาก
  function decide(mt, R, ko) {
    const ta = Object.values(R.teams || {}).find((t) => t.ref === 'a') || {}, tb = Object.values(R.teams || {}).find((t) => t.ref === 'b') || {};
    const sa = ta.score || 0, sb = tb.score || 0;
    let winner = sa > sb ? mt.a : sb > sa ? mt.b : null, tbNote = '';
    if (!winner && ko) {
      if ((ta.served || 0) !== (tb.served || 0)) { winner = (ta.served || 0) > (tb.served || 0) ? mt.a : mt.b; tbNote = 'ตัดสินจากจำนวนจาน'; }
      else if ((ta.wrong || 0) !== (tb.wrong || 0)) { winner = (ta.wrong || 0) < (tb.wrong || 0) ? mt.a : mt.b; tbNote = 'ตัดสินจากเสิร์ฟผิดน้อยกว่า'; }
      else if ((ta.lastScoreAt || 0) !== (tb.lastScoreAt || 0) && ta.lastScoreAt && tb.lastScoreAt) { winner = ta.lastScoreAt < tb.lastScoreAt ? mt.a : mt.b; tbNote = 'ตัดสินจากทำคะแนนถึงก่อน'; }
      else { winner = Math.random() < 0.5 ? mt.a : mt.b; tbNote = 'ตัดสินด้วยการจับสลาก'; }
    }
    return { sa, sb, winner: winner || null, tb: tbNote };
  }
  async function nextStage(T, ri) {
    const m = T.meta, sch = T.schedule, round = sch.rounds[ri];
    const now = fb.now(), wait = (m.breakSec || 30) * 1000;
    const ups = { [`schedule/rounds/${ri}/status`]: 'done' };
    // เริ่มนับถอยหลังนัดถัดไป (newRound = รอบที่เพิ่งสร้างใหม่ เขียนทั้งก้อน)
    const startNext = (idx, newRound) => {
      if (newRound) ups[`schedule/rounds/${idx}`] = { ...newRound, status: 'countdown', startAt: now + wait };
      else { ups[`schedule/rounds/${idx}/status`] = 'countdown'; ups[`schedule/rounds/${idx}/startAt`] = now + wait; }
      ups['schedule/current'] = idx;
    };
    const loser = (x) => (x.winner === x.a ? x.b : x.a);
    if (sch.rounds[ri + 1]) startNext(ri + 1);
    else if (m.format === 'knockout' && !round.final && round.matches.length === 2) {
      // จบรอบรองชนะเลิศ: นัดชิงชนะเลิศ + นัดชิงอันดับ 3 แข่งพร้อมกัน
      const [s1, s2] = round.matches;
      const r = toRound([[s1.winner, s2.winner], [loser(s1), loser(s2)]], { name: 'รอบชิงชนะเลิศ', stage: 'ko', final: true });
      r.matches[0].label = '🏆 ชิงชนะเลิศ'; r.matches[1].label = '🥉 ชิงอันดับ 3';
      startNext(ri + 1, r);
    } else if (m.format === 'knockout' && !round.final && round.matches.length > 2) {
      // ผู้ชนะมาแข่งกันต่อ ถ้าเหลือจำนวนคี่ เติมเชฟบอท 1 คน (สุ่มตำแหน่ง)
      const w = round.matches.map((x) => x.winner);
      if (w.length % 2) {
        const [id, t] = newBot({ ...(T.teams || {}) });
        ups[`teams/${id}`] = t;
        w.splice(Math.floor(Math.random() * (w.length + 1)), 0, id);
      }
      const pairs = inPairs(w);
      startNext(ri + 1, toRound(pairs, { name: koName(pairs.length), stage: 'ko' }));
    } else if (round.stage === 'group') {
      const pairs = firstKo({ ...T, schedule: { ...sch, rounds: sch.rounds.map((r, i) => (i === ri ? { ...r, status: 'done' } : r)) } });
      startNext(ri + 1, toRound(pairs, { name: koName(pairs.length), stage: 'ko' }));
    } else if (round.stage === 'ko' && !round.final && round.matches.length > 1) {
      const w = round.matches.map((x) => x.winner);
      const pairs = []; for (let i = 0; i < w.length; i += 2) pairs.push([w[i], w[i + 1]]);
      startNext(ri + 1, toRound(pairs, { name: koName(pairs.length), stage: 'ko' }));
    } else {
      // จบทัวร์นาเมนต์
      let champion, runnerUp, third = null;
      if (round.stage === 'ko') { const f = round.matches[0]; champion = f.winner; runnerUp = loser(f); if (round.final && round.matches[1]) third = round.matches[1].winner; }
      else { const st = standings({ ...T, schedule: { ...sch, rounds: sch.rounds.map((r, i) => (i === ri ? { ...r, status: 'done' } : r)) } }, Object.keys(T.teams)); champion = st[0].id; runnerUp = st[1]?.id; }
      ups['meta/status'] = 'finished'; ups['meta/champion'] = champion; ups['meta/runnerUp'] = runnerUp || null; ups['meta/third'] = third; ups['meta/finishedAt'] = now;
    }
    await fb.update(tp(), ups);
    const T2 = getT();
    if (ups['meta/status'] === 'finished' && saveResults && uid) await saveSummary(T2, ups['meta/champion'], ups['meta/runnerUp'], ups['meta/third']);
  }
  async function saveSummary(T, champion, runnerUp, third) {
    const m = T.meta;
    const name = (id) => T.teams?.[id]?.name || '';
    const ids = Object.keys(T.teams || {});
    const rounds = (T.schedule.rounds || []).map((r) => ({ name: r.name, matches: (r.matches || []).map((x) => ({ label: x.label || '', a: name(x.a), b: name(x.b), sa: x.sa, sb: x.sb, winner: name(x.winner), tb: x.tb || '' })) }));
    const table = m.format === 'league' ? standings(T, ids).map((r) => ({ team: name(r.id), ...r })) : [];
    await fb.set(`results/${uid}/T_${code}`, {
      type: 'tournament', at: m.createdAt, name: m.name, format: m.format, className: m.className || '', level: m.level,
      champion: name(champion), runnerUp: name(runnerUp), third: name(third), teams: Object.fromEntries(ids.map((id) => [id, { name: name(id), members: Object.values(T.teams[id].members || {}).map((p) => p.name) }])),
      rounds, table,
    });
  }

  async function tick() {
    const T = getT(); if (!T?.meta || busy) return;
    const m = T.meta;
    busy = true;
    try {
      if (m.status === 'register') {
        const ids = Object.keys(T.teams || {});
        const full = ids.length === Number(m.numTeams) && ids.every((id) => T.teams[id].bot || Object.keys(T.teams[id].members || {}).length >= 1);
        if (full) await schedule();
      } else if (m.status === 'running') {
        const ri = T.schedule.current, round = T.schedule.rounds[ri];
        if (!round) return;
        if (round.status === 'countdown') {
          await prepareRound(ri, round);
          if (!m.paused && fb.now() >= round.startAt) await startRound(ri, getT().schedule.rounds[ri]);
        } else if (round.status === 'playing') {
          const ups = {};
          let allDone = true;
          (round.matches || []).forEach((mt, mi) => {
            if (mt.status === 'done') return;
            const w = watchRoom(mt.room);
            const R = w.R;
            if (R?.meta?.status === 'ended') {
              const res = decide(mt, R, round.stage === 'ko');
              Object.assign(ups, { [`schedule/rounds/${ri}/matches/${mi}/status`]: 'done', [`schedule/rounds/${ri}/matches/${mi}/sa`]: res.sa, [`schedule/rounds/${ri}/matches/${mi}/sb`]: res.sb, [`schedule/rounds/${ri}/matches/${mi}/winner`]: res.winner, [`schedule/rounds/${ri}/matches/${mi}/tb`]: res.tb || null });
              mt.status = 'done'; mt.sa = res.sa; mt.sb = res.sb; mt.winner = res.winner; mt.tb = res.tb || null;
              setTimeout(() => dropRoom(mt.room), 3000);
            } else allDone = false;
          });
          if (Object.keys(ups).length) await fb.update(tp(), ups);
          if (allDone) await nextStage(getT(), ri);
        }
      }
    } catch (e) { console.error(e); } finally { busy = false; }
  }

  let timer = null;
  return {
    schedule,
    rooms,
    run() { if (!timer) timer = setInterval(tick, 500); },
    pause: async (on) => {
      const T = getT(), ri = T.schedule?.current, r = T.schedule?.rounds?.[ri];
      if (on) await fb.update(tp(), { 'meta/paused': true, 'meta/pauseLeft': Math.max(0, (r?.startAt || 0) - fb.now()) });
      else await fb.update(tp(), { 'meta/paused': false, ...(r?.status === 'countdown' ? { [`schedule/rounds/${ri}/startAt`]: fb.now() + (T.meta.pauseLeft || 0) } : {}) });
    },
    startNow: async () => { const T = getT(), ri = T.schedule?.current; if (T.schedule?.rounds?.[ri]?.status === 'countdown') await fb.update(tp(), { [`schedule/rounds/${ri}/startAt`]: fb.now(), 'meta/paused': false }); },
  };
}
