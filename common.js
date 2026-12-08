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
  cook: { icon: '👩‍🍳', name: 'เชฟประจำครัว', tip: 'ทุกคนช่วยกันลากอาหารได้: คว้าจากรางสไลด์ไปช่องส่งของ แล้วลากลงถาด จากนั้นกด "ตรวจแล้วถูก" ให้คนเสิร์ฟ' },
  serve: { icon: '🛎️', name: 'คนเสิร์ฟ', tip: 'ช่วยลากอาหารได้ และเป็นคนเดียวที่เขียนป้ายขอบถาด (แตะป้าย) แล้วกดเสิร์ฟเมื่อเพื่อนตรวจแล้ว' },
  helper: { icon: '🧑‍🍳', name: 'ผู้ช่วยเชฟ', tip: 'ช่วยลากอาหารได้ ถือการ์ดคำใบ้ และกด "ตรวจแล้วถูก" ก่อนเสิร์ฟ' },
};

export const STICKERS = [
  { id: 'thanks', text: 'ขอบคุณนะ', emoji: '🙏' },
  { id: 'great', text: 'เก่งมาก', emoji: '🌟' },
  { id: 'team', text: 'สุดยอดทีม', emoji: '💪' },
  { id: 'check', text: 'ตรวจเป๊ะ', emoji: '✅' },
];

export const BOT_NAMES = ['เชฟบอทมะนาว', 'เชฟบอทพริก', 'เชฟบอทกระเทียม', 'เชฟบอทตะไคร้', 'เชฟบอทใบกะเพรา', 'เชฟบอทข่า', 'เชฟบอทมะกรูด', 'เชฟบอทโหระพา'];

// ทุกคนลากอาหารได้ · หน้าที่เฉพาะมีแค่คนเสิร์ฟ (และผู้ช่วยเชฟในทีม 4 คน) สลับกันทุกจาน
export function rolesFor(n) { return n >= 4 ? ['serve', 'helper', 'cook', 'cook'] : n === 3 ? ['serve', 'cook', 'cook'] : n === 2 ? ['serve', 'cook'] : ['serve']; }
export function roleOf(team, sid) {
  const seats = team?.seats || [];
  const i = seats.indexOf(sid);
  if (i < 0) return null;
  const roles = rolesFor(seats.length);
  return roles[(i + (team.rot || 0)) % roles.length];
}
export function memberWithRole(team, role) { return (team?.seats || []).find((s) => roleOf(team, s) === role); }
export function hintHolderRole(team) { return (team?.seats || []).length >= 4 ? 'helper' : 'serve'; }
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
