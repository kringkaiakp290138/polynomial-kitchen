// common.js — ค่าคงที่และฟังก์ชันที่ใช้ร่วมกันทุกหน้า
export const TEAM_THEMES = [
  { name: 'ทีมต้มยำ', color: '#ff6b6b', emoji: '🍲' },
  { name: 'ทีมผัดไทย', color: '#ffa94d', emoji: '🍜' },
  { name: 'ทีมส้มตำ', color: '#51cf66', emoji: '🥗' },
  { name: 'ทีมข้าวมันไก่', color: '#ffd43b', emoji: '🍗' },
  { name: 'ทีมขนมครก', color: '#cc5de8', emoji: '🥞' },
  { name: 'ทีมบัวลอย', color: '#4dabf7', emoji: '🍡' },
  { name: 'ทีมแกงเขียวหวาน', color: '#20c997', emoji: '🍛' },
  { name: 'ทีมข้าวเหนียวมะม่วง', color: '#f783ac', emoji: '🥭' },
  { name: 'ทีมลอดช่อง', color: '#94d82d', emoji: '🍧' },
  { name: 'ทีมโรตี', color: '#e599f7', emoji: '🫓' },
];

// เล่นเดี่ยว: ทุกคนเป็นเชฟเดี่ยว แข่งกับเพื่อนและบอท
export const SOLO_TIP = 'ลากเอกนามและเครื่องหมายจากรางสไลด์ไปเติมในวงเล็บ (หรือแตะชิ้นแล้วแตะช่อง) เติมครบแล้วกดเสิร์ฟ';

export const BOT_NAMES = ['เชฟบอทมะนาว', 'เชฟบอทพริก', 'เชฟบอทกระเทียม', 'เชฟบอทตะไคร้', 'เชฟบอทใบกะเพรา', 'เชฟบอทข่า', 'เชฟบอทมะกรูด', 'เชฟบอทโหระพา'];

export const isBot = (sid) => String(sid).startsWith('bot');

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function toast(msg, type = '') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.innerHTML = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}
export function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
// เสียงสั้น ๆ ด้วย WebAudio (ไม่ต้องโหลดไฟล์)
let actx;
export function beep(kind = 'ok') {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { ok: [660, 880, 1320], bad: [300, 220], pop: [520], gift: [784, 988, 1175, 1568], tick: [1000] }[kind] || [600];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = kind === 'bad' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      const t0 = actx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + 0.25);
    });
  } catch (e) { /* เงียบไว้ถ้าเบราว์เซอร์ไม่รองรับ */ }
}

// กล่องถาม-ยืนยันแบบการ์ดกระดาษ (ใช้แทน confirm() ของเบราว์เซอร์) คืนค่า true เมื่อกดตกลง
export function ask(msg, { ok = 'ตกลง', cancel = 'ยกเลิก', icon = '❓', tone = 'primary' } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg-wrap';
    wrap.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><div class="dlg-ic">${icon}</div><div class="dlg-msg">${msg}</div>`
      + `<div class="dlg-btns"><button class="btn dlg-no">${cancel}</button><button class="btn ${tone} dlg-ok">${ok}</button></div></div>`;
    const done = (v) => { document.removeEventListener('keydown', onKey); wrap.classList.add('out'); setTimeout(() => wrap.remove(), 160); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); else if (e.key === 'Enter') done(true); };
    wrap.querySelector('.dlg-ok').onclick = () => done(true);
    wrap.querySelector('.dlg-no').onclick = () => done(false);
    wrap.onclick = (e) => { if (e.target === wrap) done(false); };
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    wrap.querySelector('.dlg-ok').focus();
  });
}
