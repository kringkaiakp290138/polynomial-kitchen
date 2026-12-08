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
function menuOf(poly) {
  const type = poly.some((c) => c < 0) ? 'savory' : 'sweet';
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
  const xs = p === 0 ? '' : p === 1 ? 'x' : p === 2 ? 'x²' : p === 3 ? 'x³' : 'x⁴';
  const num = p > 0 && abs === 1 ? '' : String(abs);
  if (lead) return (k < 0 ? MINUS : '') + num + xs;
  return (k < 0 ? ` ${MINUS} ` : ' + ') + num + xs;
}
// แสดงพจน์เดี่ยวบนการ์ด (มีเครื่องหมาย + นำหน้าเมื่อเป็นบวก ยกเว้นพจน์ x²)
export function fmtCard(t) { return (t.k > 0 && t.p < 2 ? '+' : '') + fmtTerm(t, true); }
export function fmtPoly(c) {
  const terms = [];
  for (let p = c.length - 1; p >= 0; p--) if (c[p]) terms.push({ k: c[p], p });
  if (!terms.length) return '0';
  return terms.map((t, i) => fmtTerm(t, i === 0)).join('');
}
export function fmtFactor(terms) {
  const ts = terms.filter(Boolean);
  if (ts.length === 1) return fmtTerm(ts[0]);
  return '(' + ts.map((t, i) => fmtTerm(t, i === 0)).join('') + ')';
}
export function termsToPoly(terms) {
  const c = [0, 0, 0, 0, 0];
  terms.forEach((t) => { if (t) c[t.p] += t.k; });
  return c;
}
const mulT = (a, b) => ({ k: a.k * b.k, p: a.p + b.p });
const eqT = (a, b) => a && b && a.k === b.k && a.p === b.p;
const eqPoly = (a, b) => [0, 1, 2, 3, 4].every((i) => (a[i] || 0) === (b[i] || 0));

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

// ---------- สร้างออเดอร์ (คำตอบแบบช่องเติมในวงเล็บ) ----------
// ชิ้นบนสายพาน: เอกนาม { t:'m', k(บวกเสมอ), p } หรือเครื่องหมาย { t:'s', v:'+'|'-' }
// ชิ้นที่เป็นคำตอบมี slot = ช่องที่ควรวาง · ตัวหลอกไม่มี slot
// form = ลำดับช่องสำหรับวาด เช่น [ {o:'('}, {s:'a0',k:'m'}, {s:'a1',k:'s'}, {s:'a2',k:'m'}, {o:')'}, ... ]
export const monoKey = (it) => `${it.k}:${it.p}`;
export const fmtMono = (it) => fmtTerm({ k: Math.abs(it.k), p: it.p });
export const fmtSign = (v) => (v === '-' ? MINUS : '+');
export const fmtPiece = (it) => (it.t === 's' ? fmtSign(it.v) : fmtMono(it));

// วงเล็บ 1 วง: [พจน์หน้า, พจน์หลัง] เรียงกำลังจากมากไปน้อย (ถ้าพจน์หน้าติดลบจะมีช่องเครื่องหมายหน้าสุด)
function bracketTokens(pre, terms, form, items) {
  const [t0, t1] = terms;
  form.push({ o: '(' });
  if (t0.k < 0) { form.push({ s: pre + 's', k: 's' }); items.push({ t: 's', v: '-', slot: pre + 's' }); }
  form.push({ s: pre + '0', k: 'm' }); items.push({ t: 'm', k: Math.abs(t0.k), p: t0.p, slot: pre + '0' });
  form.push({ s: pre + '1', k: 's' }); items.push({ t: 's', v: t1.k < 0 ? '-' : '+', slot: pre + '1' });
  form.push({ s: pre + '2', k: 'm' }); items.push({ t: 'm', k: Math.abs(t1.k), p: t1.p, slot: pre + '2' });
  form.push({ o: ')' });
}
const sortDesc = (ts) => ts.slice().sort((a, b) => b.p - a.p);

// ตัวหลอก 3 ชิ้น: เอกนาม 2 ชิ้น + เครื่องหมาย 1 ชิ้น (ไม่ซ้ำกับเอกนามที่เป็นคำตอบ)
function decoys(items, target) {
  const need = new Set(items.filter((i) => i.t === 'm').map(monoKey));
  const cands = [];
  const add = (k, p) => { k = Math.abs(k); const key = `${k}:${p}`; if (k && p <= 2 && !need.has(key) && !cands.some((c) => monoKey(c) === key)) cands.push({ t: 'm', k, p }); };
  const c0 = Math.abs(target[0]), c1 = Math.abs(target[1]);
  // คู่ตัวประกอบอื่นของพจน์ค่าคงตัว (คูณได้แต่บวกไม่ได้)
  for (let d = 1; d <= c0; d++) if (c0 % d === 0) { add(d, 0); add(c0 / d, 0); }
  add(c0, 0); add(c1, 0); add(c1, 1);
  items.filter((i) => i.t === 'm').forEach((i) => { add(i.k + 1, i.p); add(i.k - 1, i.p); add(i.k, i.p === 0 ? 1 : 0); });
  const ms = shuffle(cands).slice(0, 2);
  let guard = 0;
  while (ms.length < 2 && guard++ < 40) { const k = rnd(1, 9), p = pick([0, 1]); const key = `${k}:${p}`; if (!need.has(key) && !ms.some((m) => monoKey(m) === key)) ms.push({ t: 'm', k, p }); }
  return [...ms, { t: 's', v: pick(['+', '-']) }];
}
function finish(o, items, target, extra) {
  const all = shuffle([...items, ...decoys(items, target)]);
  o.pantry = Object.fromEntries(all.map((it) => [uid(), { ...it, loc: 'pantry' }]));
  return { ...o, ...extra };
}

// แบบ 2 วงเล็บ (a1x + b1)(a2x + b2)
export function orderFromFactors(a1, b1, a2, b2, level = 3, extra = {}) {
  const f1 = sortDesc([{ k: a1, p: 1 }, { k: b1, p: 0 }]), f2 = sortDesc([{ k: a2, p: 1 }, { k: b2, p: 0 }]);
  const target = mulPoly(termsToPoly(f1), termsToPoly(f2));
  const form = [], items = [];
  bracketTokens('a', f1, form, items); bracketTokens('b', f2, form, items);
  let kind = 'tri';
  if (a1 === a2 && b1 === b2) kind = 'square';
  else if (a1 === a2 && b1 === -b2) kind = 'diff';
  const o = { id: uid(), level, kind, target, form, answer: fmtFactor(f1) + fmtFactor(f2), ...menuOf(target) };
  return finish(o, items, target, extra);
}

// แบบดึงตัวร่วม g(c0 + c1)
export function orderGCF(g, c0, c1, extra = {}) {
  const inner = sortDesc([c0, c1]);
  const target = mulPoly(termsToPoly([g]), termsToPoly(inner));
  const form = [], items = [];
  if (g.k < 0) { form.push({ s: 'gs', k: 's' }); items.push({ t: 's', v: '-', slot: 'gs' }); }
  form.push({ s: 'g', k: 'm' }); items.push({ t: 'm', k: Math.abs(g.k), p: g.p, slot: 'g' });
  bracketTokens('a', inner, form, items);
  const o = { id: uid(), level: 1, kind: 'gcf', target, form, answer: fmtTerm(g) + fmtFactor(inner), ...menuOf(target) };
  return finish(o, items, target, extra);
}
function mulPoly(a, b) {
  const c = [0, 0, 0, 0, 0];
  a.forEach((x, i) => b.forEach((y, j) => { if (x && y && i + j < 5) c[i + j] += x * y; }));
  return c;
}

function genL1() {
  const g = pick([{ k: 2, p: 0 }, { k: 3, p: 0 }, { k: 4, p: 0 }, { k: 5, p: 0 }, { k: 1, p: 1 }, { k: 2, p: 1 }, { k: 3, p: 1 }, { k: 4, p: 1 }]);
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
// อ่านชิ้นที่วางในแต่ละช่อง (loc = 'slot:ชื่อช่อง')
export function placed(order) {
  const at = {};
  Object.values(order.pantry || {}).forEach((it) => { if (it.loc && it.loc.startsWith('slot:')) at[it.loc.slice(5)] = it; });
  return at;
}
export const slotsOf = (order) => (order.form || []).filter((x) => x.s);
export function allFilled(order) { const at = placed(order); return slotsOf(order).every((x) => at[x.s]); }
// พจน์ที่ผู้เล่นเติมในวงเล็บ (pre = 'a' | 'b') หรือหน้าวงเล็บ ('g')
function readFactor(order, at, pre) {
  if (pre === 'g') { const m = at.g; return [{ k: (at.gs?.v === '-' ? -1 : 1) * m.k, p: m.p }]; }
  const lead = at[pre + 's']?.v === '-' ? -1 : 1;
  return [{ k: lead * at[pre + '0'].k, p: at[pre + '0'].p }, { k: (at[pre + '1'].v === '-' ? -1 : 1) * at[pre + '2'].k, p: at[pre + '2'].p }];
}
const sameFactor = (a, b) => a.length === b.length && a.every((t, i) => eqT(t, b[i]));
// ข้อความแสดงคำตอบที่เติมอยู่ตอนนี้ (ช่องว่างแสดงเป็น □)
export function previewAnswer(order) {
  const at = placed(order), f = order.form || [];
  return f.map((x, i) => {
    if (x.o) return x.o;
    const it = at[x.s];
    if (x.k !== 's') return it ? fmtMono(it) : '□';
    const lead = i === 0 || f[i - 1].o === '(';
    const sg = it ? fmtSign(it.v) : '□';
    return lead ? sg : ` ${sg} `;
  }).join('');
}

export function validate(order) {
  const at = placed(order);
  const slots = slotsOf(order);
  if (!slots.every((x) => at[x.s])) return { ok: false, err: 'empty', msg: 'ยังเติมไม่ครบทุกช่อง เติมให้ครบก่อนเสิร์ฟนะ' };
  if (slots.some((x) => (x.k === 's') !== (at[x.s].t === 's'))) return { ok: false, err: 'type', msg: 'ช่องเล็กใส่เครื่องหมาย + หรือ − ส่วนช่องใหญ่ใส่เอกนาม' };
  const gcf = order.kind === 'gcf';
  const F = gcf ? [readFactor(order, at, 'g'), readFactor(order, at, 'a')] : [readFactor(order, at, 'a'), readFactor(order, at, 'b')];
  const prod = mulPoly(termsToPoly(F[0]), termsToPoly(F[1]));
  const ans = gcf ? fmtTerm(F[0][0]) + fmtFactor(F[1]) : fmtFactor(F[0]) + fmtFactor(F[1]);
  if (!eqPoly(prod, order.target)) return { ok: false, err: 'product', msg: `${ans} คูณกลับได้ ${fmtPoly(prod)} แต่ออเดอร์คือ ${fmtPoly(order.target)}` };
  const br = gcf ? [F[1]] : F;
  if (br.some((f) => f[0].p < f[1].p)) return { ok: false, err: 'order', msg: `${ans} คูณกลับได้ถูกแล้ว แต่ในวงเล็บให้เขียนพจน์ที่มี x ไว้หน้า` };
  if (br.some((f) => gcd(f[0].k, f[1].k) > 1 || (f[0].p > 0 && f[1].p > 0))) {
    return { ok: false, err: 'gcf', msg: gcf ? `${ans} ในวงเล็บยังมีตัวร่วมเหลืออยู่ ดึงตัวร่วมออกมาให้หมดนะ` : `${ans} ยังแยกตัวประกอบต่อได้ ลองดูใหม่` };
  }
  // เทียบกับคำตอบมาตรฐาน (สลับวงเล็บได้ เพราะการคูณสลับที่ได้)
  const want = {};
  Object.values(order.pantry).forEach((it) => { if (it.slot) want[it.slot] = it; });
  const W = gcf ? [readFactor(order, want, 'g'), readFactor(order, want, 'a')] : [readFactor(order, want, 'a'), readFactor(order, want, 'b')];
  const same = gcf ? sameFactor(F[0], W[0]) && sameFactor(F[1], W[1])
    : (sameFactor(F[0], W[0]) && sameFactor(F[1], W[1])) || (sameFactor(F[0], W[1]) && sameFactor(F[1], W[0]));
  if (!same) return { ok: false, err: 'form', msg: `${ans} ยังไม่ใช่รูปแบบมาตรฐาน ลองดูเครื่องหมายอีกครั้ง` };
  const special = order.kind === 'square';
  return { ok: true, special, answer: ans, msg: `${fmtPoly(order.target)} = ${ans}` };
}

// ---------- ออเดอร์ของขวัญ ----------
export const GIFT_FACTORS = [
  [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, -1], [1, -2], [1, -3], [1, -4], [1, -5], [2, 1], [2, -1], [2, 3], [3, 1], [3, -2],
];
// ด่าน 2 ใช้เฉพาะตัวประกอบแบบ (x + b) ให้ของขวัญยากเท่ากับด่านที่เล่นอยู่
export function giftChoices(n = 6, level = 3) { const pool = Number(level) === 2 ? GIFT_FACTORS.filter((f) => f[0] === 1) : GIFT_FACTORS.slice(); return shuffle(pool).slice(0, n); }
export function factorLabel([a, b]) { return fmtFactor([{ k: a, p: 1 }, { k: b, p: 0 }]); }
export function productOf(f1, f2) { return [f1[1] * f2[1], f1[0] * f2[1] + f1[1] * f2[0], f1[0] * f2[0]]; }
