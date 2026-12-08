// engine.js — เอนจินคณิตศาสตร์ของเกม "ครัวพหุนาม"
// พจน์ (term) = { k: สัมประสิทธิ์, p: กำลังของ x (0,1,2) }
// พหุนาม = อาร์เรย์สัมประสิทธิ์ [c0, c1, c2] คือ c2x² + c1x + c0

export const LEVELS = {
  1: { name: 'ด่าน 1 ดึงตัวร่วม', short: 'ดึงตัวร่วม' },
  2: { name: 'ด่าน 2 x² + bx + c', short: 'x² + bx + c' },
  3: { name: 'ด่าน 3 ax² + bx + c', short: 'ax² + bx + c' },
  4: { name: 'ด่าน 4 กำลังสองสมบูรณ์ / ผลต่างกำลังสอง', short: 'รูปแบบพิเศษ' },
  5: { name: 'ด่าน 5 ผสมทุกแบบ', short: 'ผสมทุกแบบ' },
};

const MINUS = '−';

// ---------- ชื่อเมนูคาวหวาน ----------
// พจน์บวกทั้งหมด = ของหวาน · มีพจน์ลบ = ของคาว
export const MENUS = {
  sweet: ['ข้าวเหนียวมะม่วง', 'บัวลอยไข่หวาน', 'ทับทิมกรอบ', 'ลอดช่องน้ำกะทิ', 'ขนมชั้นใบเตย', 'ทองหยิบฝอยทอง', 'กล้วยบวชชี', 'ขนมครกใบเตย', 'สังขยาฟักทอง', 'ลูกชุบผลไม้'],
  savory: ['ต้มยำกุ้ง', 'ผัดไทยกุ้งสด', 'แกงเขียวหวานไก่', 'ข้าวมันไก่', 'ส้มตำไทย', 'ผัดกะเพราหมูกรอบ', 'แกงมัสมั่นเนื้อ', 'ข้าวซอยไก่', 'หมูปิ้งข้าวเหนียว', 'ต้มข่าไก่'],
};
function menuOf(cells) {
  const type = cells.some((t) => t.k < 0) ? 'savory' : 'sweet';
  return { menuType: type, menu: MENUS[type][Math.floor(Math.random() * MENUS[type].length)] };
}
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const nz = (a, b) => { let v = 0; while (v === 0) v = rnd(a, b); return v; };
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const uid = () => Math.random().toString(36).slice(2, 8);

// ---------- การแสดงผล ----------
export function fmtTerm(t, lead = true) {
  if (!t) return '';
  const { k, p } = t;
  const abs = Math.abs(k);
  const xs = p === 0 ? '' : p === 1 ? 'x' : 'x²';
  const num = p > 0 && abs === 1 ? '' : String(abs);
  if (lead) return (k < 0 ? MINUS : '') + num + xs;
  return (k < 0 ? ` ${MINUS} ` : ' + ') + num + xs;
}
// แสดงพจน์เดี่ยวบนการ์ด (มีเครื่องหมาย + นำหน้าเมื่อเป็นบวก ยกเว้นพจน์ x²)
export function fmtCard(t) { return (t.k > 0 && t.p < 2 ? '+' : '') + fmtTerm(t, true); }
export function fmtPoly(c) {
  const terms = [];
  for (let p = 2; p >= 0; p--) if (c[p]) terms.push({ k: c[p], p });
  if (!terms.length) return '0';
  return terms.map((t, i) => fmtTerm(t, i === 0)).join('');
}
export function fmtFactor(terms) {
  const ts = terms.filter(Boolean);
  if (ts.length === 1) return fmtTerm(ts[0]);
  return '(' + ts.map((t, i) => fmtTerm(t, i === 0)).join('') + ')';
}
export function termsToPoly(terms) {
  const c = [0, 0, 0];
  terms.forEach((t) => { if (t) c[t.p] += t.k; });
  return c;
}
const mulT = (a, b) => ({ k: a.k * b.k, p: a.p + b.p });
const eqT = (a, b) => a && b && a.k === b.k && a.p === b.p;
const eqPoly = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

// แปลงข้อความหัวแถว/หัวคอลัมน์ เช่น "2x", "-x", "−3", "5" เป็นพจน์
export function parseTerm(str) {
  if (str == null) return null;
  const s = String(str).replace(/\s+/g, '').replace(/−/g, '-').replace(/^\+/, '');
  const m = s.match(/^(-?)(\d*)(x?)$/);
  if (!m || (m[2] === '' && m[3] === '')) return null;
  const sign = m[1] ? -1 : 1;
  const k = sign * (m[2] === '' ? 1 : parseInt(m[2], 10));
  if (!k) return null;
  return { k, p: m[3] ? 1 : 0 };
}

// ---------- สร้างออเดอร์ ----------
// แบบ 2×2 จากตัวประกอบ (a1x + b1)(a2x + b2)
export function orderFromFactors(a1, b1, a2, b2, level = 3, extra = {}) {
  const rows = [{ k: a1, p: 1 }, { k: b1, p: 0 }];
  const cols = [{ k: a2, p: 1 }, { k: b2, p: 0 }];
  const cells = rows.map((r) => cols.map((c) => mulT(r, c)));
  const target = termsToPoly(cells.flat());
  const correct = [];
  cells.forEach((row, i) => row.forEach((t, j) => correct.push({ id: uid(), k: t.k, p: t.p, cell: `${i}-${j}` })));
  const used = new Set(correct.map((t) => `${t.k}:${t.p}`));
  const distract = [];
  const addD = (k, p) => { const key = `${k}:${p}`; if (k && !used.has(key)) { used.add(key); distract.push({ id: uid(), k, p }); } };
  addD(-target[0], 0); // ค่าคงตัวเครื่องหมายผิด
  if (target[1]) addD(target[1], 1); // พจน์กลางที่ยังไม่แยก
  if (target[1]) { // แยกพจน์กลางผิดคู่
    const xa = cells[0][1].k, xb = cells[1][0].k;
    for (let m = 1; m < 12; m++) {
      const s = [target[1] - m, m];
      if (s[0] && s[1] && !(s.includes(xa) && s.includes(xb))) { addD(s[0], 1); addD(s[1], 1); break; }
    }
  } else { addD(2 * Math.abs(b1 * a2) || 2, 1); }
  let guard = 0;
  while (distract.length < 3 && guard++ < 50) addD(nz(-9, 9), pick([0, 1]));
  const pantry = shuffle([...correct, ...distract.slice(0, 4)]);
  let kind = 'tri';
  if (a1 === a2 && b1 === b2) kind = 'square';
  else if (a1 === a2 && b1 === -b2) kind = 'diff';
  return {
    id: uid(), level, kind, nr: 2, nc: 2, target, ...menuOf(cells.flat()),
    answer: { rows: rows.map((t) => fmtTerm(t)), cols: cols.map((t) => fmtTerm(t)) },
    pantry: Object.fromEntries(pantry.map((it) => [it.id, { k: it.k, p: it.p, loc: 'pantry', ...(it.cell ? { cell: it.cell } : {}) }])),
    ...extra,
  };
}

// แบบดึงตัวร่วม 1×2 : g(c0 + c1)
export function orderGCF(g, c0, c1, extra = {}) {
  const cells = [mulT(g, c0), mulT(g, c1)];
  const target = termsToPoly(cells);
  const correct = cells.map((t, j) => ({ id: uid(), k: t.k, p: t.p, cell: `0-${j}` }));
  const used = new Set(correct.map((t) => `${t.k}:${t.p}`));
  const distract = [];
  const addD = (k, p) => { const key = `${k}:${p}`; if (k && p <= 2 && !used.has(key)) { used.add(key); distract.push({ id: uid(), k, p }); } };
  addD(c0.k, c0.p); addD(c1.k, c1.p); addD(cells[0].k, cells[0].p === 2 ? 1 : cells[0].p + 1);
  let guard = 0;
  while (distract.length < 3 && guard++ < 50) addD(nz(-9, 9), pick([0, 1, 2]));
  return {
    id: uid(), level: 1, kind: 'gcf', nr: 1, nc: 2, target, ...menuOf(cells),
    answer: { rows: [fmtTerm(g)], cols: [fmtTerm(c0), fmtTerm(c1)] },
    pantry: Object.fromEntries(shuffle([...correct, ...distract.slice(0, 3)]).map((it) => [it.id, { k: it.k, p: it.p, loc: 'pantry', ...(it.cell ? { cell: it.cell } : {}) }])),
    ...extra,
  };
}

function genL1() {
  const g = pick([{ k: 2, p: 0 }, { k: 3, p: 0 }, { k: 4, p: 0 }, { k: 5, p: 0 }, { k: 1, p: 1 }, { k: 2, p: 1 }, { k: 3, p: 1 }, { k: 4, p: 1 }, { k: -2, p: 1 }]);
  let m, n;
  do { m = rnd(1, 3); n = nz(-7, 7); } while (gcd(m, n) !== 1);
  return orderGCF(g, { k: m, p: 1 }, { k: n, p: 0 });
}
function genL2() {
  let p, q;
  do { p = nz(-7, 7); q = nz(-7, 7); } while (p === q || p === -q);
  return orderFromFactors(1, p, 1, q, 2);
}
function genL3() {
  let a1, a2, p, q;
  do { a1 = rnd(1, 3); a2 = rnd(1, 3); p = nz(-5, 5); q = nz(-5, 5); }
  while (a1 * a2 === 1 || gcd(a1, p) !== 1 || gcd(a2, q) !== 1 || a1 * q + a2 * p === 0 || (a1 === a2 && p === q));
  return orderFromFactors(a1, p, a2, q, 3);
}
function genL4() {
  if (Math.random() < 0.5) {
    let a, p; do { a = pick([1, 1, 2, 3]); p = nz(-6, 6); } while (gcd(a, p) !== 1);
    return orderFromFactors(a, p, a, p, 4);
  }
  let a, p; do { a = pick([1, 1, 2, 3]); p = rnd(1, 7); } while (gcd(a, p) !== 1);
  return orderFromFactors(a, p, a, -p, 4);
}
export function genOrder(level) {
  const L = Number(level) === 5 ? rnd(1, 4) : Number(level);
  return [null, genL1, genL2, genL3, genL4][L]();
}
// ออเดอร์จากคลังของครู { type:'gcf', g, c0, c1 } หรือ { type:'bin', a1,b1,a2,b2 }
export function orderFromBank(item) {
  if (item.type === 'gcf') return orderGCF(parseTerm(item.g), parseTerm(item.c0), parseTerm(item.c1), { custom: true });
  const lv = (item.a1 === item.a2 && Math.abs(item.b1) === Math.abs(item.b2)) ? 4 : (item.a1 * item.a2 === 1 ? 2 : 3);
  return orderFromFactors(+item.a1, +item.b1, +item.a2, +item.b2, lv, { custom: true });
}

// ---------- ตรวจคำตอบ ----------
// state = { headers: {r0,r1,c0,c1}, items: pantry ที่มี loc = 'cell:i-j' }
export function validate(order, headers = {}, pantry = {}) {
  const { nr, nc } = order;
  const cellItem = {};
  Object.values(pantry || {}).forEach((it) => { if (it.loc && it.loc.startsWith('cell:')) cellItem[it.loc.slice(5)] = it; });
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
    if (!cellItem[`${i}-${j}`]) return { ok: false, err: 'empty', msg: 'ถาดยังมีช่องว่าง วางวัตถุดิบให้ครบทุกช่องก่อนนะ' };
  }
  const rows = [], cols = [];
  for (let i = 0; i < nr; i++) { const t = parseTerm(headers['r' + i]); if (!t) return { ok: false, err: 'header', msg: 'ยังเขียนขอบถาดด้านซ้ายไม่ครบ' }; rows.push(t); }
  for (let j = 0; j < nc; j++) { const t = parseTerm(headers['c' + j]); if (!t) return { ok: false, err: 'header', msg: 'ยังเขียนขอบถาดด้านบนไม่ครบ' }; cols.push(t); }
  const sum = termsToPoly(Object.values(cellItem));
  if (!eqPoly(sum, order.target)) {
    return { ok: false, err: 'sum', msg: `รวมทุกช่องในถาดได้ ${fmtPoly(sum)} แต่ออเดอร์คือ ${fmtPoly(order.target)} ลองเลือกวัตถุดิบใหม่` };
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
    const want = mulT(rows[i], cols[j]);
    const have = cellItem[`${i}-${j}`];
    if (!eqT(want, have)) {
      return { ok: false, err: 'cell', msg: `ช่องแถว ${i + 1} คอลัมน์ ${j + 1}: ${fmtTerm(rows[i])} × ${fmtTerm(cols[j])} = ${fmtTerm(want)} แต่ในช่องเป็น ${fmtTerm(have)}` };
    }
  }
  if (order.kind === 'gcf') {
    const r = rows[0];
    const g = gcd(cols[0].k, cols[1].k);
    if ((Math.abs(r.k) === 1 && r.p === 0) || g > 1 || (cols[0].p > 0 && cols[1].p > 0)) {
      return { ok: false, err: 'gcf', msg: `ในวงเล็บ ${fmtFactor(cols)} ยังมีตัวร่วมเหลืออยู่ ดึงออกมาให้หมดนะ` };
    }
  } else {
    if (gcd(rows[0].k, rows[1].k) > 1) return { ok: false, err: 'gcf', msg: `${fmtFactor(rows)} ยังแยกตัวประกอบต่อได้ ลองดูใหม่` };
    if (gcd(cols[0].k, cols[1].k) > 1) return { ok: false, err: 'gcf', msg: `${fmtFactor(cols)} ยังแยกตัวประกอบต่อได้ ลองดูใหม่` };
  }
  const f1 = fmtFactor(rows), f2 = fmtFactor(cols);
  const special = order.kind !== 'gcf' && eqPoly(termsToPoly(rows), termsToPoly(cols));
  const answer = order.kind === 'gcf' ? `${f1}${f2}` : special ? `${f1}²` : `${f1}${f2}`;
  return { ok: true, special, answer, msg: `${fmtPoly(order.target)} = ${answer}` };
}

// ---------- คำใบ้ 3 ขั้น ----------
export function hints(order) {
  const [c, b, a] = order.target;
  const items = Object.values(order.pantry).filter((it) => it.cell).sort((x, y) => x.cell.localeCompare(y.cell));
  if (order.kind === 'gcf') {
    const g = order.answer.rows[0];
    return [
      'ดูว่าทุกพจน์ในออเดอร์มีอะไรเหมือนกัน ทั้งตัวเลขและ x',
      `ตัวร่วมที่มากที่สุดคือ ${g} เขียนไว้ที่ขอบซ้าย`,
      `${fmtTerm(items[0])} ÷ ${g} = ${order.answer.cols[0]} และ ${fmtTerm(items[1])} ÷ ${g} = ${order.answer.cols[1]}`,
    ];
  }
  const x1 = items.find((i) => i.cell === '0-1'), x2 = items.find((i) => i.cell === '1-0');
  const h1 = `วาง ${fmtTerm({ k: a, p: 2 })} ไว้มุมซ้ายบน และ ${fmtTerm({ k: c, p: 0 })} ไว้มุมขวาล่าง`;
  let h2;
  if (order.kind === 'diff') h2 = `ออเดอร์นี้ไม่มีพจน์ x ต้องใช้ "คู่ศูนย์" ${fmtCard(x1)} กับ ${fmtCard(x2)} ซึ่งรวมกันได้ 0`;
  else if (a === 1) h2 = `หาสองจำนวนที่คูณกันได้ ${fmtTerm({ k: c, p: 0 })} และบวกกันได้ ${fmtTerm({ k: b, p: 0 })}`;
  else h2 = `หาสองพจน์ที่คูณกันได้ ${fmtTerm({ k: a * c, p: 2 })} และบวกกันได้ ${fmtTerm({ k: b, p: 1 })}`;
  const h3 = order.kind === 'diff'
    ? `ช่องที่เหลือคือ ${fmtCard(x1)} และ ${fmtCard(x2)} (ทแยงกัน)`
    : `แยก ${fmtTerm({ k: b, p: 1 })} เป็น ${fmtCard(x1)} และ ${fmtCard(x2)}`;
  return [h1, h2, h3];
}

// ---------- ออเดอร์ของขวัญ ----------
export const GIFT_FACTORS = [
  [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, -1], [1, -2], [1, -3], [1, -4], [1, -5], [2, 1], [2, -1], [2, 3], [3, 1], [3, -2],
];
// ด่าน 2 ใช้เฉพาะตัวประกอบแบบ (x + b) ให้ของขวัญยากเท่ากับด่านที่เล่นอยู่
export function giftChoices(n = 6, level = 3) { const pool = Number(level) === 2 ? GIFT_FACTORS.filter((f) => f[0] === 1) : GIFT_FACTORS.slice(); return shuffle(pool).slice(0, n); }
export function factorLabel([a, b]) { return fmtFactor([{ k: a, p: 1 }, { k: b, p: 0 }]); }
export function productOf(f1, f2) { return [f1[1] * f2[1], f1[0] * f2[1] + f1[1] * f2[0], f1[0] * f2[0]]; }

// ---------- บอท: คำตอบที่ถูก ----------
export function solution(order) {
  const headers = {};
  order.answer.rows.forEach((t, i) => { headers['r' + i] = t.replace(/−/g, '-'); });
  order.answer.cols.forEach((t, j) => { headers['c' + j] = t.replace(/−/g, '-'); });
  return headers;
}
