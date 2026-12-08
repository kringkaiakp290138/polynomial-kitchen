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

export const ROLE_INFO = {
  pantry: { icon: '🧺', name: 'คนหาวัตถุดิบ', tip: 'คว้าวัตถุดิบที่ถูกต้องจากรางสไลด์ ลากไปวางที่ช่องส่งของ (หรือแตะ 1 ครั้งเพื่อส่ง) และกด "ตรวจแล้วถูก" ก่อนเสิร์ฟ' },
  tray: { icon: '🍱', name: 'คนจัดถาด', tip: 'ลากวัตถุดิบจากช่องส่งของ ไปวางในช่องถาดให้เป็นรูปสี่เหลี่ยมที่ถูกต้อง' },
  serve: { icon: '🛎️', name: 'คนตรวจและเสิร์ฟ', tip: 'แตะป้ายขอบถาด เขียนตัวประกอบ แล้วกดเสิร์ฟเมื่อเพื่อนตรวจแล้ว' },
  helper: { icon: '🧑‍🍳', name: 'ผู้ช่วยเชฟ', tip: 'ถือการ์ดคำใบ้ และกด "ตรวจแล้วถูก" ก่อนเสิร์ฟ' },
  trayserve: { icon: '🍱', name: 'คนจัดถาดและเสิร์ฟ', tip: 'ลากวัตถุดิบจากช่องส่งของลงถาด แตะป้ายขอบถาดเขียนตัวประกอบ แล้วกดเสิร์ฟเมื่อเพื่อนตรวจแล้ว' },
  all: { icon: '👨‍🍳', name: 'เชฟเดี่ยว', tip: 'ทำทุกหน้าที่เอง: คว้าอาหารจากรางสไลด์ไปช่องส่งของ ลากลงถาด เขียนป้ายขอบถาด แล้วกดเสิร์ฟ' },
};

export const STICKERS = [
  { id: 'thanks', text: 'ขอบคุณนะ', emoji: '🙏' },
  { id: 'great', text: 'เก่งมาก', emoji: '🌟' },
  { id: 'team', text: 'สุดยอดทีม', emoji: '💪' },
  { id: 'check', text: 'ตรวจเป๊ะ', emoji: '✅' },
];

export const BOT_NAMES = ['เชฟบอทมะนาว', 'เชฟบอทพริก', 'เชฟบอทกระเทียม', 'เชฟบอทตะไคร้', 'เชฟบอทใบกะเพรา', 'เชฟบอทข่า', 'เชฟบอทมะกรูด', 'เชฟบอทโหระพา'];

// หน้าที่ในทีม (สลับกันทุกจาน) · ทีม 2 คนรวมหน้าที่ · ทีม 1 คนทำทุกหน้าที่เอง
export function rolesFor(n) { return n >= 4 ? ['pantry', 'tray', 'serve', 'helper'] : n === 3 ? ['pantry', 'tray', 'serve'] : n === 2 ? ['pantry', 'trayserve'] : ['all']; }
export const canPantry = (r) => r === 'pantry' || r === 'all';
export const canTray = (r) => r === 'tray' || r === 'trayserve' || r === 'all';
export const isServer = (r) => r === 'serve' || r === 'trayserve' || r === 'all';
export function roleOf(team, sid) {
  const seats = team?.seats || [];
  const i = seats.indexOf(sid);
  if (i < 0) return null;
  const roles = rolesFor(seats.length);
  return roles[(i + (team.rot || 0)) % roles.length];
}
export function memberWithRole(team, role) { return (team?.seats || []).find((s) => roleOf(team, s) === role); }
export function hintHolderRole(team) { const n = (team?.seats || []).length; return n >= 4 ? 'helper' : rolesFor(n).find(isServer); }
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
