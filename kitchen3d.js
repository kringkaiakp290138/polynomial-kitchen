// kitchen3d.js — ฉาก 3 มิติของครัว (Three.js)
// createKitchen  : ครัวของผู้เล่นบนเครื่องนักเรียน (ลาก/แตะชิ้นไปเติมในวงเล็บได้)
// createOverview : ครัวทุกคนบนจอหน้าห้อง
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fmtPiece, placed } from './engine.js';
import * as A from './assets.js';

const FONT = 'Mitr, Sarabun, sans-serif';
const texCache = new Map();
// รอฟอนต์ภาษาไทยโหลดเสร็จ แล้ววาดป้ายใหม่ (ถ้าโหลดไม่ได้ภายใน 3 วินาทีจะใช้ฟอนต์สำรอง)
const fontWatchers = new Set();
const fontsReady = Promise.race([
  document.fonts?.load ? document.fonts.load('600 64px Mitr').catch(() => {}) : Promise.resolve(),
  new Promise((r) => setTimeout(r, 3000)),
]);
fontsReady.then(() => { texCache.clear(); fontWatchers.forEach((f) => f()); });
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function labelTex(text, { bg = '#ffffff', fg = '#212529', w = 256, h = 256, font = 120, border = null, radius = 30 } = {}) {
  const key = [text, bg, fg, w, h, font, border].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; rr(g, 0, 0, w, h, radius); g.fill(); }
  if (border) { g.lineWidth = 12; g.strokeStyle = border; rr(g, 6, 6, w - 12, h - 12, radius - 6); g.stroke(); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = font; g.font = `600 ${fs}px ${FONT}`;
  while (g.measureText(text).width > w * 0.86 && fs > 18) { fs -= 4; g.font = `600 ${fs}px ${FONT}`; }
  g.fillText(text, w / 2, h / 2 + fs * 0.06);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
function labelPlane(text, w, d, opt) {
  const ratio = w / d;
  const tex = labelTex(text, { w: Math.round(256 * Math.max(1, ratio)), h: Math.round(256 * Math.max(1, 1 / ratio)), ...opt });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
function setPlaneText(mesh, text, w, d, opt) {
  const ratio = w / d;
  const tex = labelTex(text, { w: Math.round(256 * Math.max(1, ratio)), h: Math.round(256 * Math.max(1, 1 / ratio)), ...opt });
  if (mesh.material.map === tex) return; // ข้อความเดิม ไม่ต้องเปลี่ยนพื้นผิว
  mesh.material.map = tex; mesh.material.needsUpdate = true;
}
function standSign(text, w, h, opt) {
  const tex = labelTex(text, { w: Math.round(256 * w / h), h: 256, ...opt });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
}
const box = (w, h, d, color, r = 0.08) => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  m.castShadow = true; m.receiveShadow = true; return m;
};


// ---------- ชิ้นบนสายพาน ----------
// เอกนาม = อาหาร (x² แผ่นใหญ่ · x แท่ง · ค่าคงตัว ก้อนเล็ก) ใช้ของหวานหรือของคาวตามเมนูของจาน
const PIECE = { 2: [1.5, 1.5], 1: [1.5, 0.62], 0: [0.75, 0.75] };
const SIGN_SIZE = [0.8, 0.8];
const FOOD_LEN = { 2: 1.35, 1: 1.5, 0: 0.8 }; // ความยาวของโมเดลอาหารบนราง
const fmat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
function addM(g, geo, color, x = 0, y = 0, z = 0, o) { const m = new THREE.Mesh(geo, fmat(color, o)); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; }
const rbox = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
function makeFood(g, p, savory, w, d) {
  if (p >= 2 && !savory) { // ขนมชั้นใบเตย 5 ชั้น
    for (let i = 0; i < 5; i++) addM(g, rbox(w, 0.075, d, 0.03), i % 2 ? '#fdf6e3' : '#40c057', 0, 0.04 + i * 0.075);
    return 0.38;
  }
  if (p >= 2) { // ขนมปังหน้าหมู
    addM(g, rbox(w, 0.2, d, 0.08), '#e8b86d', 0, 0.1);
    addM(g, rbox(w - 0.16, 0.1, d - 0.16, 0.05), '#a63d23', 0, 0.24);
    for (let i = 0; i < 12; i++) addM(g, new THREE.SphereGeometry(0.035, 6, 4), '#fff9db', (Math.random() - 0.5) * (w - 0.35), 0.3, (Math.random() - 0.5) * (d - 0.35));
    return 0.31;
  }
  if (p === 1 && !savory) { // ทองม้วน 2 ม้วน
    [-0.15, 0.15].forEach((z) => { const m = addM(g, new THREE.CylinderGeometry(0.15, 0.15, w * 0.97, 18), '#f2b33d', 0, 0.15, z); m.rotation.z = Math.PI / 2; });
    return 0.31;
  }
  if (p === 1) { // หมูปิ้งไม้
    const st = addM(g, new THREE.CylinderGeometry(0.03, 0.03, w, 8), '#d8c3a5', 0, 0.13, 0); st.rotation.z = Math.PI / 2;
    [-0.54, -0.18, 0.18, 0.54].forEach((x) => addM(g, rbox(0.31, 0.24, 0.5, 0.08), '#8c3a17', x, 0.14, 0));
    return 0.27;
  }
  if (!savory) { // วุ้นกะทิ 2 ชั้น
    addM(g, rbox(w, 0.22, d, 0.05), '#37b24d', 0, 0.11, 0);
    addM(g, rbox(w, 0.14, d, 0.05), '#fffaf0', 0, 0.29);
    return 0.37;
  }
  addM(g, rbox(w, 0.34, d, 0.09), '#d98a2b', 0, 0.17); // เต้าหู้ทอด
  return 0.35;
}
// เครื่องหมาย: แผ่นป้ายสี่เหลี่ยม (+ สีฟ้า · − สีแดง)
function makeSign(g, v) {
  addM(g, rbox(0.8, 0.16, 0.8, 0.07), v === '-' ? '#c92a2a' : '#1971c2', 0, 0.08, 0);
  return 0.17;
}
function makePiece(item, savory) {
  const sign = item.t === 's';
  const [w, d] = sign ? SIGN_SIZE : PIECE[Math.min(2, item.p)];
  const g = new THREE.Group();
  // อาหารจาก Kenney (ถ้ายังโหลดไม่เสร็จ ใช้รูปทรงที่วาดเองไปก่อน)
  let top;
  if (sign) top = makeSign(g, item.v);
  else {
    const m = A.food(A.foodName(item.p, savory), FOOD_LEN[Math.min(2, item.p)]);
    if (m) { g.add(m); top = m.userData.height; } else top = makeFood(g, item.p, savory, w, d);
  }
  // ป้ายบอกค่า (อ่านง่ายเสมอ ไม่ขึ้นกับแสง) อยู่ขอบหน้า เพื่อให้ยังเห็นของ
  const tw = sign ? 0.72 : item.p === 0 ? 0.8 : 0.95, td = sign ? 0.72 : 0.5;
  const opt = sign
    ? { bg: item.v === '-' ? '#e03131' : '#1c7ed6', fg: '#ffffff', font: 230, border: '#ffffff', radius: 60 }
    : { bg: '#fffaf0', fg: '#3b2a1a', font: 205, border: '#c49a6c', radius: 44 };
  const tag = labelPlane(fmtPiece(item), tw, td, opt);
  tag.position.set(0, sign ? top + 0.03 : 0.12 + top * 0.35, sign ? 0 : d / 2 + td * 0.25); g.add(tag);
  g.userData.tag = tag;
  // ป้ายตัวใหญ่ ใช้ตอนวางในวงเล็บ ให้อ่านง่ายบนจอเล็ก
  if (!sign) {
    const big = labelPlane(fmtPiece(item), 1.45, 0.78, { bg: '#fffaf0', fg: '#3b2a1a', font: 230, border: '#c49a6c', radius: 50 });
    big.position.set(0, top + 0.06, 0.1); big.visible = false; g.add(big); g.userData.bigTag = big;
  }
  // พื้นที่แตะ (มองไม่เห็น) และวงแสงตอนถูกเลือก
  const hit = new THREE.Mesh(new THREE.BoxGeometry(w, top + 0.1, d), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = top / 2; g.add(hit);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, d + 0.4), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.55 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; glow.visible = false; g.add(glow);
  g.userData.glow = glow;
  return g;
}
// คืนหน่วยความจำของวัตถุที่ไม่ใช้แล้ว (ไม่ลบพื้นผิวป้ายที่เก็บไว้ใช้ซ้ำ)
function disposeTree(obj) {
  obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (!m.userData?.keep) m.dispose(); }); });
}

// ---------- กระดานคำตอบ (ช่องเติมในวงเล็บ) ----------
// ขนาดช่อง: เอกนามช่องใหญ่ · เครื่องหมายช่องเล็ก · วงเล็บ
const BW = { m: 1.3, s: 0.8, o: 0.34, gap: 0.04 };
function boardLayout(form, maxW) {
  const ws = form.map((x) => (x.o ? BW.o : x.k === 's' ? BW.s : BW.m));
  const total = ws.reduce((a, b) => a + b, 0) + BW.gap * (form.length - 1);
  const k = Math.min(1, maxW / total);
  let x = -total * k / 2;
  return { k, cells: form.map((f, i) => { const w = ws[i] * k; const c = { ...f, x: x + w / 2, w }; x += w + BW.gap * k; return c; }) };
}

// ---------- ฉากสนามประลองครัว (ใช้ร่วมกัน) ----------
function bannerTex(line1, line2, sub) {
  const key = ['banner', line1, line2, sub].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  // ป้ายไม้: แผ่นไม้ไล่สี ลายเสี้ยนไม้ ขอบเข้ม และหัวตะปูที่มุม
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#a47148'); gr.addColorStop(1, '#7f5539');
  g.fillStyle = gr; rr(g, 0, 0, 1024, 256, 26); g.fill();
  g.strokeStyle = 'rgba(60, 30, 10, .18)'; g.lineWidth = 3;
  for (let y = 28; y < 250; y += 22) { g.beginPath(); g.moveTo(16, y); for (let x = 16; x <= 1008; x += 48) g.lineTo(x, y + Math.sin(x * 0.013 + y) * 4); g.stroke(); }
  g.lineWidth = 10; g.strokeStyle = '#5e3a1f'; rr(g, 6, 6, 1012, 244, 22); g.stroke();
  [[30, 30], [994, 30], [30, 226], [994, 226]].forEach(([x, y]) => { g.fillStyle = '#3f2714'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.fillStyle = '#c9a27a'; g.beginPath(); g.arc(x - 2, y - 2, 3, 0, 7); g.fill(); });
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffe7a8'; g.font = `600 52px ${FONT}`; g.fillText(line1, 512, 78);
  g.fillStyle = '#fff6e3'; let fs = 84; g.font = `600 ${fs}px ${FONT}`;
  while (g.measureText(line2).width > 940 && fs > 30) { fs -= 4; g.font = `600 ${fs}px ${FONT}`; }
  g.fillText(line2, 512, 158);
  if (sub) { g.fillStyle = '#f3dcb8'; g.font = `400 34px ${FONT}`; g.fillText(sub, 512, 210); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
// อัฒจันทร์ผู้ชม: แถวโค้งรอบจุดกึ่งกลาง (arc = มุมกว้าง, center = ทิศหันหน้า)
function makeStands(radius, rows, arc, center = Math.PI / 2, perRow = 30) {
  const grp = new THREE.Group();
  for (let r = 0; r < rows; r++) {
    const rad = radius + r * 1.3;
    const top = new THREE.Mesh(new THREE.RingGeometry(rad, rad + 1.3, 48, 1, center - arc / 2, arc), new THREE.MeshStandardMaterial({ color: r % 2 ? '#a47148' : '#b98457', side: THREE.DoubleSide }));
    top.rotation.x = -Math.PI / 2; top.position.y = r * 0.9 + 0.3; grp.add(top);
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.9, 48, 1, true, Math.PI / 2 - (center + arc / 2), arc), new THREE.MeshStandardMaterial({ color: '#7f5539', side: THREE.DoubleSide }));
    riser.position.y = r * 0.9 - 0.15; grp.add(riser);
  }
  const count = rows * perRow;
  const fans = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.35, 3, 8), new THREE.MeshStandardMaterial({ roughness: 0.7 }), count);
  const colors = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#f783ac', '#ffa94d', '#b197fc', '#ffffff'];
  const base = [];
  let i = 0;
  for (let r = 0; r < rows; r++) for (let k = 0; k < perRow; k++) {
    const a = center - arc / 2 + arc * (k + 0.5 + (Math.random() - 0.5) * 0.5) / perRow;
    const rad = radius + r * 1.3 + 0.65;
    base.push({ x: Math.cos(a) * rad, y: r * 0.9 + 0.75, z: -Math.sin(a) * rad, ph: Math.random() * 6 });
    fans.setColorAt(i, new THREE.Color(colors[Math.floor(Math.random() * colors.length)])); i++;
  }
  grp.add(fans);
  const m4 = new THREE.Matrix4();
  grp.userData.update = (t, cheer) => {
    base.forEach((b, j) => { m4.makeTranslation(b.x, b.y + Math.max(0, Math.sin(t * (cheer ? 9 : 2) + b.ph)) * (cheer ? 0.35 : 0.06), b.z); fans.setMatrixAt(j, m4); });
    fans.instanceMatrix.needsUpdate = true;
  };
  grp.userData.update(0, false);
  return grp;
}
// ลำแสงสปอตไลต์ (โปร่งแสง)
function makeBeam(color = '#fff3bf', h = 16, r = 3) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 32, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.geometry.translate(0, -h / 2, 0);
  return m;
}
// พื้นสนามหญ้า มีทางเดินดินเป็นวง
function arenaFloor(scene, radius) {
  const floor = new THREE.Mesh(new THREE.CircleGeometry(radius * 2.2, 64), new THREE.MeshStandardMaterial({ color: '#97bb6a', roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.6; floor.receiveShadow = true; scene.add(floor);
  [0.55, 0.75].forEach((k) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * k, radius * k + 0.5, 96), new THREE.MeshStandardMaterial({ color: '#d9bd8c', roughness: 1 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.58; ring.receiveShadow = true; scene.add(ring);
  });
  return floor;
}
// ท้องฟ้าโทนอบอุ่น (ฟ้าอ่อนไล่ลงเป็นสีครีม)
let skyCache = null;
function skyTex() {
  if (skyCache) return skyCache;
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#bcdbe0'); gr.addColorStop(0.55, '#e9e4cc'); gr.addColorStop(1, '#f6e4c0');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  skyCache = new THREE.CanvasTexture(c); skyCache.colorSpace = THREE.SRGBColorSpace; skyCache.userData.keep = true;
  return skyCache;
}
const SKY_FOG = '#efe2c4', WOOD_GAP = '#6b4325';
// ต้นไม้และพุ่มไม้แบบโลว์โพลี (ดูเหมือนกระดาษพับ) วางเป็นวงรอบสนาม
// รวมรูปทรงที่สีเดียวกันเป็นก้อนเดียว เพื่อให้วาดเร็ว (ไม่กี่ครั้งต่อเฟรม) ไม่กระตุกบนมือถือ
function natureRing(scene, rIn, rOut, n, cz = 0) {
  const grp = new THREE.Group();
  const byColor = new Map();
  const put = (geo, color, m4) => { const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m4); if (!byColor.has(color)) byColor.set(color, []); byColor.get(color).push(g); };
  const LEAF = ['#6a994e', '#7fb069', '#5c8d4a', '#8fbf6a', '#4f7f3f'];
  const tm = new THREE.Matrix4(), lm = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = rIn + rnd() * (rOut - rIn), kind = rnd(), s = 0.9 + rnd() * 0.9;
    q.setFromAxisAngle(v.set(0, 1, 0), rnd() * 6);
    tm.compose(v.set(Math.cos(a) * r, -0.6, cz + Math.sin(a) * r), q, sc.set(s, s, s));
    const part = (geo, color, x, y, z, sy = 1) => put(geo, color, lm.copy(tm).multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(1, sy, 1))));
    if (kind < 0.45) { // ต้นสน: กรวยซ้อน 3 ชั้น
      part(new THREE.CylinderGeometry(0.15, 0.2, 0.9, 6), '#7f5539', 0, 0.45, 0);
      for (let k = 0; k < 3; k++) part(new THREE.ConeGeometry(1.1 - k * 0.28, 1.2, 7), LEAF[(i + k) % 5], 0, 1.2 + k * 0.6, 0);
    } else if (kind < 0.8) { // ต้นไม้พุ่มกลม
      part(new THREE.CylinderGeometry(0.14, 0.2, 1.2, 6), '#7f5539', 0, 0.6, 0);
      part(new THREE.IcosahedronGeometry(0.95, 0), LEAF[i % 5], 0, 1.85, 0);
    } else { // พุ่มไม้มีดอก
      part(new THREE.IcosahedronGeometry(0.6, 0), LEAF[(i + 2) % 5], 0, 0.35, 0, 0.75);
      ['#f4a7b9', '#ffd166', '#ffffff'].forEach((fc, k) => part(new THREE.IcosahedronGeometry(0.11, 0), fc, Math.cos(k * 2.1) * 0.42, 0.55, Math.sin(k * 2.1) * 0.42));
    }
  }
  byColor.forEach((geos, color) => {
    const merged = mergeGeometries(geos); geos.forEach((g) => g.dispose());
    merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 }));
    grp.add(mesh);
  });
  scene.add(grp); return grp;
}


function makeRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // คำนวณเงาครั้งเดียวต่อเฟรม (เดิมคำนวณซ้ำทั้ง 3 ช่อง ทำให้มือถือวาดช้า)
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}
function addLights(scene, k = 1) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe3c2, 1.3 * k));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5 * k);
  sun.position.set(5, 14, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  scene.add(sun);
}

// ---------- ระบบอนุภาคฉลอง ----------
function makeConfetti(scene) {
  const parts = [];
  const colors = [0xff6b6b, 0xffd43b, 0x51cf66, 0x4dabf7, 0xcc5de8, 0xff922b];
  return {
    burst(at, n = 70) {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.28), new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
        m.position.copy(at);
        m.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 7, 5 + Math.random() * 5, (Math.random() - 0.5) * 7), life: 1.8, spin: (Math.random() - 0.5) * 12 };
        scene.add(m); parts.push(m);
      }
    },
    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const m = parts[i], u = m.userData;
        u.v.y -= 12 * dt; m.position.addScaledVector(u.v, dt);
        m.rotation.x += u.spin * dt; m.rotation.y += u.spin * dt * 0.7;
        u.life -= dt;
        if (u.life <= 0) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); parts.splice(i, 1); }
      }
    },
  };
}

// ---------- ลูกค้าและไรเดอร์ส่งอาหาร ----------
// หน้าลูกค้าวาดด้วยเส้นบนผืนผ้าใบ: รอ (ยิ้มเล็ก) · ดีใจ (ยิ้มกว้าง ตาโค้ง) · เสียใจ (ปากคว่ำ มีน้ำตา)
const faceCache = {};
function faceTex(mood) {
  if (faceCache[mood]) return faceCache[mood];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd8a8'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#343a40'; g.fillStyle = '#343a40'; g.lineWidth = 12; g.lineCap = 'round';
  if (mood === 'happy') { // ตาโค้งยิ้ม ปากกว้าง แก้มแดง
    [88, 168].forEach((x) => { g.beginPath(); g.arc(x, 112, 20, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); });
    g.fillStyle = '#c92a2a'; g.beginPath(); g.arc(128, 150, 50, 0, Math.PI); g.fill();
    g.fillStyle = 'rgba(255,107,107,.45)'; [62, 194].forEach((x) => { g.beginPath(); g.arc(x, 150, 20, 0, Math.PI * 2); g.fill(); });
  } else if (mood === 'sad') { // คิ้วตก ปากคว่ำ น้ำตา
    [88, 168].forEach((x) => { g.beginPath(); g.arc(x, 118, 11, 0, Math.PI * 2); g.fill(); });
    g.beginPath(); g.moveTo(66, 84); g.lineTo(108, 96); g.moveTo(190, 84); g.lineTo(148, 96); g.stroke();
    g.beginPath(); g.arc(128, 205, 40, Math.PI * 1.2, Math.PI * 1.8); g.stroke();
    g.fillStyle = '#4dabf7'; g.beginPath(); g.ellipse(80, 152, 10, 18, 0, 0, Math.PI * 2); g.fill();
  } else { // รออาหาร
    [88, 168].forEach((x) => { g.beginPath(); g.arc(x, 115, 12, 0, Math.PI * 2); g.fill(); });
    g.beginPath(); g.arc(128, 150, 32, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (faceCache[mood] = t);
}
const SHIRTS = ['#4c6ef5', '#12b886', '#f76707', '#ae3ec9', '#e64980', '#1098ad'];
function makeCustomer() {
  const g = new THREE.Group();
  const shirt = SHIRTS[Math.floor(Math.random() * SHIRTS.length)];
  const legs = addM(g, new THREE.CylinderGeometry(0.2, 0.22, 0.55, 12), '#343a40', 0, 0.28, 0);
  const body = addM(g, new THREE.CapsuleGeometry(0.34, 0.5, 4, 14), shirt, 0, 0.95, 0);
  [-1, 1].forEach((sd) => { const arm = addM(g, new THREE.CapsuleGeometry(0.09, 0.45, 4, 8), shirt, sd * 0.42, 0.95, 0.05); arm.rotation.z = sd * 0.25; g.userData['arm' + sd] = arm; });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), fmat('#ffd8a8')); head.position.y = 1.72; head.castShadow = true; g.add(head);
  // ผมคลุมเฉพาะด้านหลังศีรษะ ให้กล้องที่มองจากด้านบนเห็นหน้าชัด
  const hair = addM(g, new THREE.SphereGeometry(0.385, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), ['#212529', '#5c3d2e', '#862e9c'][Math.floor(Math.random() * 3)], 0, 1.73, -0.1);
  hair.rotation.x = -0.75;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), new THREE.MeshBasicMaterial({ map: faceTex('wait'), transparent: true }));
  face.position.set(0, 1.78, 0.3); face.rotation.x = -0.75; g.add(face);
  const bubble = standSign('', 2.9, 0.74, { bg: '#ffffff', fg: '#212529', font: 120, radius: 70, border: '#fab005' }); bubble.position.set(0, 2.6, 0.2); bubble.rotation.x = -0.6; bubble.visible = false; g.add(bubble);
  g.scale.setScalar(1.45);
  g.userData.face = face; g.userData.bubble = bubble; g.userData.parts = [legs, body, hair];
  return g;
}
function setMood(c, mood, say) {
  c.userData.face.material.map = faceTex(mood); c.userData.face.material.needsUpdate = true;
  const b = c.userData.bubble;
  if (say) { setPlaneText(b, say, 2.9, 0.74, { bg: mood === 'sad' ? '#fff5f5' : '#ffffff', fg: mood === 'sad' ? '#c92a2a' : '#2b8a3e', font: 120, radius: 70, border: mood === 'sad' ? '#ff8787' : '#69db7c' }); b.visible = true; }
  else b.visible = false;
}
function makeRider() {
  const g = new THREE.Group();
  // ตัวรถ (หันหน้าไปทาง +x)
  const wheelGeo = new THREE.TorusGeometry(0.2, 0.08, 10, 20);
  [-0.5, 0.5].forEach((x) => { const w = addM(g, wheelGeo, '#212529', x, 0.28, 0); g.userData['w' + x] = w; });
  addM(g, rbox(1.0, 0.18, 0.3, 0.06), '#e03131', 0, 0.45, 0);
  addM(g, rbox(0.3, 0.42, 0.32, 0.08), '#e03131', 0.42, 0.62, 0);
  addM(g, rbox(0.06, 0.06, 0.6, 0.03), '#adb5bd', 0.5, 0.86, 0);
  addM(g, new THREE.SphereGeometry(0.07, 10, 8), '#fff3bf', 0.58, 0.72, 0, { emissive: '#fff3bf', emissiveIntensity: 0.8 });
  // คนขับ ใส่หมวกกันน็อก
  [addM(g, new THREE.CapsuleGeometry(0.17, 0.32, 4, 10), '#2b8a3e', -0.02, 0.88, 0),
    addM(g, new THREE.SphereGeometry(0.19, 16, 12), '#2f9e44', 0.02, 1.27, 0),
    addM(g, rbox(0.06, 0.12, 0.26, 0.02), '#212529', 0.18, 1.27, 0)].forEach((m) => { m.userData.riderPart = true; });
  // กล่องอาหารด้านหลัง
  addM(g, rbox(0.5, 0.46, 0.5, 0.06), '#40c057', -0.42, 0.85, 0);
  const tag = labelPlane('🍱', 0.42, 0.42, { bg: null, font: 190 }); tag.position.set(-0.42, 1.09, 0); g.add(tag);
  g.userData.size = 1.3;
  return g;
}

// =====================================================================
// ครัวของผู้เล่น (เครื่องนักเรียน)
// =====================================================================
// ผังครัวแบบแคบและลึก เพื่อให้เห็นชัดบนมือถือแนวตั้ง: รางสไลด์ด้านบน กระดานคำตอบด้านล่าง
const SHELF_Z = -6.05, BOARD_Z = -1.45, SLOT_SCALE = 0.8;
// รางสไลด์วัตถุดิบ 2 ราง เลื่อนจากขวาไปซ้าย วนจนกว่าจะเลือกชิ้นที่ถูกครบ
const BELT_Z = [-7.1, -5.0], BELT_LOOP = 11, BELT_SPEED = 0.85, BELT_SHOW = 3.55;
const HIST_MS = 1200; // ช่วงเวลาย้อนหลังที่ยอมให้แตะโดนชิ้นบนรางสไลด์
function stripeTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#c99a62'; g.fillRect(0, 0, 128, 64);
  // ไม้ระแนง: ร่องเข้มคั่นทุกแผ่น และไฮไลต์ขอบ
  for (let x = 0; x < 128; x += 32) { g.fillStyle = '#9c6f3e'; g.fillRect(x, 0, 5, 64); g.fillStyle = 'rgba(255, 240, 210, .35)'; g.fillRect(x + 5, 0, 3, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 1); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createKitchen(container) {
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  scene.background = skyTex();
  scene.fog = new THREE.Fog(SKY_FOG, 34, 70);
  addLights(scene, 0.75);
  const confetti = makeConfetti(scene);

  // สนาม: พื้น วงแหวนไฟ อัฒจันทร์ สปอตไลต์
  arenaFloor(scene, 30);
  const stands = makeStands(9.6, 5, Math.PI * 0.85, Math.PI / 2, 24); stands.position.z = -2.6; scene.add(stands);
  natureRing(scene, 17, 30, 46, -3);
  [-5, 5].forEach((x) => { const sp = new THREE.SpotLight('#fff1d6', 0.9, 0, 0.5, 0.7, 0); sp.position.set(x, 15, 3); sp.target.position.set(0, 0, -1); scene.add(sp, sp.target); });

  // สถานีทำอาหาร: เคาน์เตอร์สแตนเลส แท่นวัตถุดิบ
  const counter = box(9, 0.4, 10.8, '#d8b07a', 0.15); counter.material.roughness = 0.75; counter.position.set(0, -0.35, -5.35); scene.add(counter);
  const trim = box(9.3, 0.12, 11.1, '#8a5a33', 0.06); trim.position.set(0, -0.5, -5.35); scene.add(trim);
  const shelf = box(8.2, 0.2, 5.4, '#a47148', 0.08); shelf.position.set(0, -0.12, SHELF_Z); scene.add(shelf);
  const shelfRim = box(8.5, 0.1, 5.7, '#6b4325', 0.05); shelfRim.position.set(0, -0.2, SHELF_Z); scene.add(shelfRim);
  // รางสไลด์ + อุโมงค์ทางเข้า (ขวา) และทางออก (ซ้าย)
  const beltTex = stripeTex();
  BELT_Z.forEach((z) => {
    const belt = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.12, 1.75), [fmat('#7f5539'), fmat('#7f5539'), new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.8 }), fmat('#7f5539'), fmat('#7f5539'), fmat('#7f5539')]);
    belt.position.set(0, 0.0, z); belt.receiveShadow = true; scene.add(belt);
    [-1, 1].forEach((sd) => { const rail = box(8.2, 0.16, 0.08, '#6b4325', 0.03); rail.position.set(0, 0.1, z + sd * 0.9); scene.add(rail); });
  });
  [-1, 1].forEach((sd) => {
    const tunnel = box(1.3, 1.25, 4.6, '#7a9e5a', 0.18); tunnel.position.set(sd * 4.05, 0.55, SHELF_Z); scene.add(tunnel);
    const lip = box(0.14, 1.3, 4.7, '#4f7f3f', 0.05); lip.position.set(sd * 3.38, 0.56, SHELF_Z); scene.add(lip);
  });
  fontsReady.then(() => {
    const arrow = labelPlane('⬅ ⬅ ⬅', 2.2, 0.5, { bg: null, fg: '#6b4325', font: 130 }); arrow.position.set(0, 0.07, (BELT_Z[0] + BELT_Z[1]) / 2); scene.add(arrow);
    const hint = labelPlane('⬇ ลากมาเติมในวงเล็บ ⬇', 4.6, 0.5, { bg: 'rgba(251,243,226,0.92)', fg: '#5b3a1e', font: 120, radius: 60 }); hint.position.set(0, -0.12, -3.0); scene.add(hint);
  });
  let beltPos = 0, beltSpeed = BELT_SPEED, beltMult = 1;
  // ทางวิ่งของไรเดอร์ (ด้านขวา) และลานรับอาหารของลูกค้า (ด้านหลัง)
  const road = box(1.3, 0.4, 12.6, '#c9a66b', 0.1); road.position.set(5.25, -0.35, -5.8); scene.add(road);
  const deck = box(12.2, 0.4, 2.2, '#a47148', 0.1); deck.position.set(0.3, -0.35, -11.75); scene.add(deck);
  const deckRim = box(12.4, 0.1, 2.4, '#6b4325', 0.05); deckRim.position.set(0.3, -0.5, -11.75); scene.add(deckRim);
  fontsReady.then(() => { const pk = labelPlane('🛎️ จุดรับอาหาร', 2.6, 0.5, { bg: 'rgba(251,243,226,0.92)', fg: '#5b3a1e', font: 120, radius: 60 }); pk.position.set(-3.2, -0.13, -11.1); scene.add(pk); });
  // ป้ายไฟ LED แสดงชื่อเมนู
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.1), new THREE.MeshBasicMaterial({ transparent: true }));
  banner.position.set(0, 6.5, -14.5); banner.rotation.x = -0.15; scene.add(banner); // อยู่เหนือช่องลูกค้า (ชื่อเมนูแสดงที่แถบโจทย์แล้ว)
  const setBanner = (o) => { banner.material.map = bannerTex('🏟️ สนามประลองครัว', o ? `${o.menuType === 'savory' ? '🍲' : '🍮'} ${o.menu || ''}` : 'พร้อมประลอง!', o ? (o.menuType === 'savory' ? 'เมนูของคาว' : 'เมนูของหวาน') : ''); banner.material.needsUpdate = true; };
  fontsReady.then(() => setBanner(state.order));

  const zones = [];
  const zoneMat = new THREE.MeshBasicMaterial({ visible: false }); zoneMat.userData.keep = true;
  const addZone = (w, d, x, z, key) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), zoneMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); m.userData.zone = key; scene.add(m); zones.push(m); return m; };
  addZone(7.4, 5.4, 0, SHELF_Z, 'pantry');

  let boardGroup = null, slotZones = [], slotCenters = {}, slotMeshes = {}, slotScale = SLOT_SCALE;
  const pieces = new Map(); // id -> group
  let state = { order: null, selected: null };
  let orderId = null;
  const handlers = {};
  const emit = (ev, ...a) => (handlers[ev] || []).forEach((f) => f(...a));
  const SLOT_COLOR = { m: '#efe6d2', s: '#d0ebff' }, SLOT_HOVER = '#d3f9d8';

  // กระดานคำตอบ: ช่องเติมเอกนาม ช่องเติมเครื่องหมาย และวงเล็บ ตามรูปแบบคำตอบของจานนี้
  function buildBoard(order) {
    if (boardGroup) { scene.remove(boardGroup); slotZones.forEach((z) => { const i = zones.indexOf(z); if (i >= 0) zones.splice(i, 1); }); disposeTree(boardGroup); }
    boardGroup = new THREE.Group(); scene.add(boardGroup);
    slotZones = []; slotCenters = {}; slotMeshes = {};
    const L = boardLayout(order.form || [], 8.2);
    slotScale = SLOT_SCALE * L.k;
    const base = box(8.8, 0.3, 2.1, '#c08a58', 0.15); base.position.set(0, -0.05, BOARD_Z); boardGroup.add(base);
    const rim = box(9.0, 0.1, 2.3, '#7f5539', 0.05); rim.position.set(0, -0.15, BOARD_Z); boardGroup.add(rim);
    L.cells.forEach((c) => {
      if (c.o) {
        const br = labelPlane(c.o, c.w * 1.5, 1.7, { bg: null, fg: '#4a2c16', font: 520 }); br.position.set(c.x, 0.13, BOARD_Z); boardGroup.add(br);
        return;
      }
      let plate;
      if (c.k === 's') { // ช่องเครื่องหมาย: จานรองกลม
        plate = new THREE.Mesh(new THREE.CylinderGeometry(c.w / 2, c.w / 2 - 0.04, 0.08, 28), new THREE.MeshStandardMaterial({ color: SLOT_COLOR.s, roughness: 0.5 }));
        plate.position.set(c.x, 0.14, BOARD_Z);
        const hint = labelPlane('+ −', c.w * 0.9, 0.42, { bg: null, fg: '#2f6690', font: 150 }); hint.position.set(c.x, 0.19, BOARD_Z + 0.42); boardGroup.add(hint);
      } else { // ช่องเอกนาม: จานสี่เหลี่ยม
        plate = box(c.w - 0.06, 0.08, 1.6, SLOT_COLOR.m, 0.08); plate.position.set(c.x, 0.14, BOARD_Z);
      }
      plate.receiveShadow = true; boardGroup.add(plate);
      slotMeshes[c.s] = { mesh: plate, k: c.k };
      const zm = new THREE.Mesh(new THREE.PlaneGeometry(c.w + BW.gap * L.k, 1.8), zoneMat); zm.rotation.x = -Math.PI / 2; zm.position.set(c.x, 0.2, BOARD_Z); zm.userData.zone = `slot:${c.s}`;
      boardGroup.add(zm); zones.push(zm); slotZones.push(zm);
      slotCenters[c.s] = [c.x, BOARD_Z - 0.05];
    });
  }

  function rebuild(order) {
    pieces.forEach((g) => { scene.remove(g); disposeTree(g); }); pieces.clear();
    if (drag) drag = null;
    buildBoard(order);
    const savory = order.menuType === 'savory';
    Object.entries(order.pantry || {}).forEach(([id, it]) => {
      const g = makePiece(it, savory); g.userData.itemId = id;
      g.traverse((o) => { o.userData.itemId = id; });
      scene.add(g); pieces.set(id, g);
    });
    layout(true);
  }

  function targetFor(id, it, ids) {
    if (it.loc && it.loc.startsWith('slot:')) { const c = slotCenters[it.loc.slice(5)]; if (c) return [c[0], 0.2, c[1]]; }
    return beltSpot(ids.indexOf(id), ids.length);
  }
  // ตำแหน่งบนรางสไลด์ ณ ขณะนี้ (ช่องประจำของแต่ละชิ้นไม่เปลี่ยน ชิ้นที่ถูกหยิบไปจะเว้นช่องว่างไว้)
  function beltSpot(idx, n) {
    const lane = idx % 2, slot = Math.floor(idx / 2), perLane = Math.max(1, Math.ceil(n / 2));
    const sp = BELT_LOOP / perLane;
    const u = ((slot * sp + lane * sp / 2 + beltPos) % BELT_LOOP + BELT_LOOP) % BELT_LOOP;
    return [BELT_LOOP / 2 - u, 0.08, BELT_Z[lane]];
  }
  function layout(snap = false) {
    if (!state.order) return;
    const P = state.order.pantry || {};
    const ids = Object.keys(P);
    ids.forEach((id) => {
      const g = pieces.get(id); if (!g || g === drag?.g) return;
      const it = P[id];
      const [x, y, z] = targetFor(id, it, ids);
      const sel = state.selected === id;
      g.userData.target = new THREE.Vector3(x, y + (sel ? 0.55 : 0), z);
      g.userData.onBelt = (it.loc || 'pantry') === 'pantry';
      if (!g.userData.onBelt) g.visible = true;
      g.userData.scale = g.userData.onBelt ? 1 : slotScale;
      if (g.userData.bigTag) { g.userData.bigTag.visible = !g.userData.onBelt; g.userData.tag.visible = g.userData.onBelt; }
      g.userData.glow.visible = sel;
      if (snap) { g.position.copy(g.userData.target); g.scale.setScalar(g.userData.scale); }
    });
  }

  // ---------- กล้อง 3 มุม (แบ่งจอ 3 ส่วน) ----------
  // ช่องบนหน้าเว็บที่มี data-vp="belt" | "board" | "cust" บอกตำแหน่งของแต่ละมุมบนจอ
  // แต่ละมุมกำหนดกล่องที่ต้องเห็นทั้งหมด กล้องจะถอยให้กล่องพอดีช่องของตัวเอง
  const VPS = {
    belt: { dir: [0, 1, 0.55], min: [-3.35, 0, -8.0], max: [3.35, 0.9, -4.1] },
    board: { dir: [0, 1, 0.3], min: [-4.3, 0, -2.3], max: [4.3, 0.7, -0.6] },
    cust: { dir: [0, 0.5, 1], min: [-2.2, -0.2, -12.4], max: [3.2, 3.2, -11.1], extra: [[0, 4.5, -11.75]] },
  };
  const cams = {}, rects = {};
  Object.keys(VPS).forEach((k) => { cams[k] = new THREE.PerspectiveCamera(k === 'cust' ? 38 : 40, 1, 0.1, 160); });
  const camera = cams.board;
  const fitCache = {}, tmpCam = new THREE.PerspectiveCamera();
  function fitView(name, aspect, fov) {
    const key = name + ':' + aspect.toFixed(3);
    if (fitCache[key]) return fitCache[key];
    const v = VPS[name];
    const dir = new THREE.Vector3(...v.dir).normalize();
    const corners = [];
    [v.min[0], v.max[0]].forEach((x) => [v.min[1], v.max[1]].forEach((y) => [v.min[2], v.max[2]].forEach((z) => corners.push(new THREE.Vector3(x, y, z)))));
    (v.extra || []).forEach((q) => corners.push(new THREE.Vector3(...q)));
    tmpCam.fov = fov; tmpCam.aspect = aspect; tmpCam.near = 0.1; tmpCam.far = 500; tmpCam.updateProjectionMatrix();
    const look = new THREE.Vector3((v.min[0] + v.max[0]) / 2, (v.min[1] + v.max[1]) / 2, (v.min[2] + v.max[2]) / 2);
    const place = (d) => { tmpCam.position.copy(look).addScaledVector(dir, d); tmpCam.lookAt(look); tmpCam.updateMatrixWorld(); return corners.map((c) => c.clone().project(tmpCam)); };
    const fits = (d) => place(d).every((p) => Math.abs(p.x) <= 0.97 && Math.abs(p.y) <= 0.95 && p.z < 1);
    let dist = 30;
    for (let k = 0; k < 4; k++) {
      let lo = 1, hi = 400;
      for (let i = 0; i < 32; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
      dist = hi;
      const ys = place(dist).map((p) => p.y);
      const off = (Math.max(...ys) + Math.min(...ys)) / 2; // จัดให้อยู่กึ่งกลางแนวตั้ง
      if (Math.abs(off) < 0.01) break;
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(tmpCam.quaternion);
      look.addScaledVector(up, off * dist * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    }
    return (fitCache[key] = { pos: look.clone().addScaledVector(dir, dist), look });
  }
  function measure() {
    const w = container.clientWidth || 300, h = container.clientHeight || 300;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    const cr = container.getBoundingClientRect();
    Object.keys(VPS).forEach((k) => {
      const el = container.querySelector(`[data-vp="${k}"]`);
      const r = el ? el.getBoundingClientRect() : null;
      rects[k] = r && r.width > 4 && r.height > 4 ? { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height } : null;
      if (rects[k]) {
        const c = cams[k]; c.aspect = rects[k].w / rects[k].h; c.updateProjectionMatrix();
        const f = fitView(k, c.aspect, c.fov); c.position.copy(f.pos); c.lookAt(f.look); c.updateMatrixWorld();
      }
    });
  }
  const ro = new ResizeObserver(measure); ro.observe(container);
  container.querySelectorAll('[data-vp]').forEach((e) => ro.observe(e));
  measure();

  // ---------- การลากและแตะ (ข้ามช่องได้: ลากจากรางสไลด์ไปวางในวงเล็บ) ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
  let drag = null;
  let canDrag = () => false;
  const el = renderer.domElement;
  // หาว่านิ้วอยู่ในช่องไหน แล้วยิงลำแสงจากกล้องของช่องนั้น
  // ตรวจตำแหน่งช่องบนจอใหม่ทุกครั้งที่แตะ (เผื่อหน้าจอขยับ/เปลี่ยนขนาดโดยที่ระบบไม่แจ้ง เช่น แป้นพิมพ์มือถือเพิ่งปิด)
  function freshRects() {
    const cr = container.getBoundingClientRect();
    const moved = Object.keys(VPS).some((k) => {
      const e2 = container.querySelector(`[data-vp="${k}"]`), r = e2 ? e2.getBoundingClientRect() : null, o = rects[k];
      if (!r || !o) return !!r !== !!o;
      return Math.abs(r.left - cr.left - o.x) > 1 || Math.abs(r.top - cr.top - o.y) > 1 || Math.abs(r.width - o.w) > 1 || Math.abs(r.height - o.h) > 1;
    });
    if (moved || Math.abs(container.clientWidth - el.clientWidth) > 1 || Math.abs(container.clientHeight - el.clientHeight) > 1) measure();
  }
  let lastPt = null;
  function setNdc(e) {
    const cr = el.getBoundingClientRect(), px = e.clientX - cr.left, py = e.clientY - cr.top;
    lastPt = { px, py };
    const k = ['belt', 'board', 'cust'].find((n) => { const r = rects[n]; return r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; });
    if (!k) return null;
    const r = rects[k];
    ndc.set(((px - r.x) / r.w) * 2 - 1, -((py - r.y) / r.h) * 2 + 1);
    ray.setFromCamera(ndc, cams[k]);
    return k;
  }
  // หาชิ้นที่นิ้วแตะ: ยิงเส้นตรงไปโดนชิ้นก่อน ถ้าไม่โดน (บนรางสไลด์) ดูว่านิ้วแตะใกล้ชิ้นไหนที่สุด
  // โดยเทียบทั้งตำแหน่งปัจจุบันและตำแหน่งย้อนหลังไม่เกิน HIST_MS เพราะภาพที่ผู้เล่นเห็นบนมือถืออาจช้ากว่าตำแหน่งจริง
  // ยิ่งสายพานเร็ว ระยะคลาดยิ่งมาก (อาการ "รอบแรกลากไม่ติด แต่ปรับช้าสุดแล้วลากได้")
  const hitPiece = (k) => {
    const hs = ray.intersectObjects([...pieces.values()].filter((g) => g.visible), true);
    const id = hs.find((h) => h.object.userData.itemId)?.object.userData.itemId;
    if (id || k !== 'belt' || !lastPt) return id || null;
    const r = rects[k], cam = cams[k], v = new THREE.Vector3(); let best = null, bd = Infinity;
    const dist = (x, y, z) => { v.set(x, y + 0.2, z).project(cam); return Math.hypot(r.x + (v.x + 1) / 2 * r.w - lastPt.px, r.y + (1 - v.y) / 2 * r.h - lastPt.py); };
    pieces.forEach((g, pid) => {
      if (!g.userData.onBelt) return;
      const pts = [...(g.userData.hist || []).filter((h) => h.v), ...(g.visible ? [{ x: g.position.x, z: g.position.z }] : [])];
      pts.forEach((h) => { const d = dist(h.x, g.position.y, h.z); if (d < bd) { bd = d; best = pid; } });
    });
    return bd < Math.max(34, r.w * 0.09) ? best : null;
  };
  const hitZone = () => { const hs = ray.intersectObjects(zones, false); const sl = hs.find((h) => h.object.userData.zone.startsWith('slot:')); return (sl || hs[0])?.object.userData.zone || null; };
  const paintSlots = (z) => Object.entries(slotMeshes).forEach(([k, s]) => s.mesh.material.color.set(z === 'slot:' + k ? SLOT_HOVER : SLOT_COLOR[s.k]));
  // ยกเลิกการลากค้าง (เช่น นิ้วหลุดจากจอ สลับแอป หรือระบบแย่งการแตะ) ให้ชิ้นกลับที่เดิม
  function cancelDrag() { if (!drag) return; drag = null; paintSlots(null); layout(); }
  const safe = (f) => (e) => { try { f(e); } catch (err) { console.error(err); drag = null; } };
  el.addEventListener('pointerdown', safe((e) => {
    if (drag) cancelDrag();
    freshRects();
    const vk = setNdc(e);
    if (!vk) return;
    const id = hitPiece(vk);
    if (id && canDrag(id)) {
      drag = { id, g: pieces.get(id), x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* บางเครื่องไม่รองรับ */ }
      return;
    }
    if (id) { emit('tapPiece', id); return; }
    const z = hitZone();
    if (z) emit('tapZone', z);
  }));
  el.addEventListener('pointermove', safe((e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
    if (!drag.moved) return;
    const k = setNdc(e);
    if (!k) return;
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(dragPlane, p)) { drag.g.position.set(p.x, 0.9, p.z); drag.g.visible = true; }
    paintSlots(hitZone());
  }));
  const endDrag = safe((e) => {
    if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.pid)) return;
    const d = drag; drag = null;
    paintSlots(null);
    if (e.type === 'pointerup') {
      if (d.moved) { if (setNdc(e)) { const z = hitZone(); if (z) emit('drop', d.id, z); } }
      else emit('tapPiece', d.id);
    }
    layout();
  });
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  el.addEventListener('lostpointercapture', endDrag);
  window.addEventListener('blur', cancelDrag);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDrag(); });
  // ภาพ 3 มิติหลุดเมื่อสลับแอปบางเครื่อง: ขอให้เบราว์เซอร์คืนให้ แล้ววาดต่อ
  el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelDrag(); });

  // ---------- ลูกค้ารอรับอาหาร + ไรเดอร์ส่งอาหาร (ตัวละคร Kenney) ----------
  const Y = -0.15, SPOT = new THREE.Vector3(0, Y, -11.75), DOOR = new THREE.Vector3(-4.5, Y, -11.75);
  // ไรเดอร์ขี่เข้ามาจากขอบขวาของช่องลูกค้า แล้วจอดข้างลูกค้า
  const ROUTE = [new THREE.Vector3(6.2, Y, -11.35), new THREE.Vector3(1.35, Y, -11.35)];
  const D = { cust: null, cPhase: 'none', ct: 0, rider: null, dish: null, phase: 'none', t: 0, ok: null };
  const anims = new Set(); // ตัวละครที่ต้องอัปเดตท่าทางทุกเฟรม
  let custNo = Math.floor(Math.random() * A.CUSTOMERS.length);
  // คำพูด/อิโมจิเหนือหัว
  function bubble(c, text, good) {
    let b = c.userData.bubbleSign;
    const opt = { bg: good ? '#ffffff' : '#fff5f5', fg: good ? '#2b8a3e' : '#c92a2a', font: 120, radius: 70, border: good ? '#69db7c' : '#ff8787' };
    if (!b) { b = standSign(text, 3.0, 0.8, opt); b.position.set(0, (c.userData.h || 2.4) + 0.75, 0.2); c.add(b); c.userData.bubbleSign = b; }
    else setPlaneText(b, text, 3.0, 0.8, opt);
    b.visible = !!text;
  }
  function play(c, clip, once) { if (c?.userData.play) c.userData.play(clip, { once }); }
  function makeKCustomer() {
    const name = A.CUSTOMERS[custNo++ % A.CUSTOMERS.length];
    const c = A.character(name, 2.5);
    if (!c) return makeCustomer(); // ยังโหลดตัวละครไม่เสร็จ: ใช้ตัวที่วาดเอง
    c.userData.h = 2.5; c.userData.kenney = true; anims.add(c);
    return c;
  }
  function makeKRider() {
    const g = makeRider();
    const r = A.character(A.RIDER, 1.55);
    if (r) {
      // แทนคนขับที่วาดเองด้วยตัวละคร Kenney ท่าขี่รถ
      g.children.filter((m) => m.userData.riderPart).forEach((m) => { m.visible = false; });
      r.rotation.y = Math.PI / 2; r.position.set(-0.05, 0.3, 0); g.add(r); play(r, 'drive'); anims.add(r); g.userData.char = r;
    }
    return g;
  }
  function makeDish() {
    const m = A.food('styrofoam-dinner', 0.75, false);
    if (m) return m;
    const g = new THREE.Group();
    addM(g, rbox(0.62, 0.14, 0.46, 0.05), '#212529', 0, 0.07, 0);
    const dome = addM(g, new THREE.SphereGeometry(0.28, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#ced4da', 0, 0.14, 0, { metalness: 0.6, roughness: 0.3 }); dome.scale.set(1.05, 0.8, 0.8);
    return g;
  }
  function drop(o) { if (!o) return; scene.remove(o); o.traverse((x) => anims.delete(x)); anims.delete(o); disposeTree(o); }
  function clearRider() { drop(D.rider); drop(D.dish); D.rider = D.dish = null; D.phase = 'none'; }
  function newCustomer() {
    drop(D.cust);
    if (!charsDone) { D.cust = null; D.cPhase = 'gone'; custWanted = true; return; }
    D.cust = makeKCustomer(); D.cust.position.copy(DOOR); scene.add(D.cust);
    D.cPhase = 'enter'; D.ct = 0; play(D.cust, 'walk');
  }
  function deliver() {
    clearRider();
    if (!D.cust || D.cPhase === 'leave' || D.cPhase === 'gone') { charsDone = true; custWanted = false; newCustomer(); D.cust.position.copy(SPOT); D.cPhase = 'wait'; play(D.cust, 'idle'); }
    D.rider = makeKRider(); D.rider.position.copy(ROUTE[0]); D.rider.rotation.y = Math.PI; scene.add(D.rider);
    D.dish = makeDish(); D.dish.position.set(0, 0.5, BOARD_Z); scene.add(D.dish);
    D.phase = 'load'; D.t = 0; D.ok = null;
  }
  const lerpV = (a, b, k) => a.clone().lerp(b, Math.max(0, Math.min(1, k)));
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  function walk(c, t) { if (c.userData.kenney) return; c.position.y = Y + Math.abs(Math.sin(t * 9)) * 0.08; [-1, 1].forEach((sd) => { const a = c.userData['arm' + sd]; if (a) a.rotation.x = Math.sin(t * 9) * 0.5 * sd; }); }
  const hands = (c) => c.position.clone().add(new THREE.Vector3(0, (c.userData.h || 2.4) * 0.45, 0.45));
  function react(ok) {
    const c = D.cust;
    if (ok) {
      D.cPhase = 'happy';
      if (c.userData.kenney) { play(c, 'emote-yes', true); bubble(c, '😄 อร่อยมาก ขอบคุณนะ!', true); } else setMood(c, 'happy', 'อร่อยมาก ขอบคุณนะ!');
      confetti.burst(SPOT.clone().add(new THREE.Vector3(0, 2.4, 0.5)), 70); cheerT = 2.5;
    } else {
      D.cPhase = 'sad';
      if (c.userData.kenney) { play(c, 'emote-no', true); bubble(c, '😢 ไม่ใช่ที่สั่งไว้…', false); } else setMood(c, 'sad', 'ไม่ใช่ที่สั่งไว้…');
    }
  }
  function updateDelivery(dt) {
    anims.forEach((a) => a.userData.update?.(dt));
    const c = D.cust;
    if (c) {
      D.ct += dt;
      if (D.cPhase === 'enter') { const k = Math.min(1, D.ct / 1.6); c.position.copy(lerpV(DOOR, SPOT, k)); c.rotation.y = k < 1 ? Math.PI / 2 : 0; walk(c, D.ct); if (k >= 1) { D.cPhase = 'wait'; c.position.y = Y; if (c.userData.kenney) play(c, 'idle'); else setMood(c, 'wait'); } }
      else if (D.cPhase === 'wait') { c.rotation.y = c.userData.kenney ? 0 : Math.sin(D.ct * 1.5) * 0.15; }
      else if (D.cPhase === 'happy') { if (!c.userData.kenney) c.position.y = Y + Math.abs(Math.sin(D.ct * 8)) * 0.25; c.rotation.y = 0; }
      else if (D.cPhase === 'sad') { if (!c.userData.kenney) c.rotation.y = Math.sin(D.ct * 14) * 0.35; c.position.y = Y; }
      else if (D.cPhase === 'leave') {
        const k = Math.min(1, D.ct / 1.8); c.position.copy(lerpV(SPOT, DOOR, k)); c.rotation.y = -Math.PI / 2; walk(c, D.ct);
        if (D.ok && D.dish && D.phase === 'leave') D.dish.position.copy(hands(c));
        if (k >= 1) { drop(c); D.cust = null; D.cPhase = 'gone'; }
      }
    }
    if (D.phase === 'none') return;
    D.t += dt;
    const r = D.rider;
    const onBox = () => r.position.clone().add(new THREE.Vector3(0.4, 1.0, 0));
    if (D.phase === 'load') { // อาหารลอยขึ้นจากกระดานคำตอบ แล้วไปอยู่บนรถไรเดอร์
      const k = Math.min(1, D.t / 0.5);
      D.dish.position.set(0, 0.5 + k * 2.5, BOARD_Z - k * 1.5); D.dish.scale.setScalar(Math.max(0.01, 1 - k));
      if (k >= 1) { D.phase = 'go'; D.t = 0; D.dish.scale.setScalar(1); }
    } else if (D.phase === 'go') { // ขี่เข้ามาหาลูกค้า
      const k = Math.min(1, D.t / 1.6);
      r.position.copy(lerpV(ROUTE[0], ROUTE[1], ease(k))); r.rotation.y = Math.PI; r.position.y = Y + Math.abs(Math.sin(D.t * 20)) * 0.03;
      D.dish.position.copy(onBox());
      if (k >= 1) { D.phase = 'wait'; D.t = 0; emit('arrived'); }
    } else if (D.phase === 'wait') {
      D.dish.position.copy(onBox());
      if (D.ok !== null && D.cust) { D.phase = 'react'; D.t = 0; D.ct = 0; react(D.ok); }
    } else if (D.phase === 'react') {
      if (D.ok && D.cust) { D.dish.position.copy(lerpV(onBox(), hands(D.cust), D.t / 0.6)); if (D.t > 0.6 && D.cust.userData.kenney && !D.held) { D.held = true; } }
      if (D.t >= 1.8) {
        D.phase = 'leave'; D.t = 0; D.held = false;
        if (D.cust) { D.cPhase = 'leave'; D.ct = 0; bubble(D.cust, ''); if (D.cust.userData.kenney) play(D.cust, D.ok ? 'walk' : 'walk'); else D.cust.userData.bubble.visible = false; }
        emit('delivered', D.ok);
      }
    } else if (D.phase === 'leave') { // ไรเดอร์ขี่ออกไป (ตอบผิด = เอาอาหารกลับไปด้วย)
      const k = Math.min(1, D.t / 1.4);
      r.position.copy(lerpV(ROUTE[1], ROUTE[0], ease(k))); r.rotation.y = 0;
      if (!D.ok) D.dish.position.copy(r.position.clone().add(new THREE.Vector3(-0.4, 1.0, 0)));
      if (k >= 1) clearRider();
    }
  }

  // ---------- วนเรนเดอร์ (วาด 3 ช่องด้วยกล้องของแต่ละช่อง) ----------
  const clock = new THREE.Clock();
  let alive = true, shakeT = 0, cheerT = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    // รางเลื่อนต่อไปจนกว่าชิ้นที่ถูกจะถูกหยิบออกครบ แล้วค่อย ๆ หยุด
    if (state.order) {
      const P = state.order.pantry || {};
      const want = Object.values(P).some((it) => it.slot && (it.loc || 'pantry') === 'pantry') ? BELT_SPEED * beltMult : 0;
      beltSpeed += (want - beltSpeed) * Math.min(1, dt * 2);
      if (want === 0 && beltSpeed < 0.02) beltSpeed = 0;
      beltPos += beltSpeed * dt;
      beltTex.offset.x -= beltSpeed * dt * 9 / 8.2;
      const ids = Object.keys(P);
      ids.forEach((id, i) => {
        const g = pieces.get(id);
        if (!g || g === drag?.g || !g.userData.onBelt) return;
        const [x, y, z] = beltSpot(i, ids.length);
        const far = Math.abs(g.position.x - x) > 1.5 || Math.abs(g.position.z - z) > 0.6;
        if (far) g.position.lerp(new THREE.Vector3(x, y, z), 0.25); else g.position.set(x, y, z);
        g.visible = Math.abs(x) < BELT_SHOW;
        // จำตำแหน่งย้อนหลังสั้น ๆ ไว้ใช้ตอนแตะ (ภาพบนจอมือถือช้ากว่าตำแหน่งจริงได้ โดยเฉพาะตอนเครื่องยังโหลดของช่วงแรก)
        const hist = g.userData.hist || (g.userData.hist = []);
        hist.push({ t: performance.now(), x: g.position.x, z: g.position.z, v: g.visible });
        while (hist.length > 2 && performance.now() - hist[0].t > HIST_MS) hist.shift();
      });
    }
    pieces.forEach((g) => {
      if (g === drag?.g || !g.userData.target) return;
      if (!g.userData.onBelt) g.position.lerp(g.userData.target, 0.22);
      const s = g.scale.x + ((g.userData.scale || 1) - g.scale.x) * 0.2; g.scale.setScalar(s);
    });
    if (state.selected && pieces.get(state.selected)) pieces.get(state.selected).rotation.y = Math.sin(clock.elapsedTime * 5) * 0.06;
    updateDelivery(dt);
    confetti.update(dt);
    stands.userData.update(clock.elapsedTime, cheerT > 0); if (cheerT > 0) cheerT -= dt;
    const H = container.clientHeight;
    renderer.shadowMap.needsUpdate = true;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, container.clientWidth, H); renderer.setClearColor(WOOD_GAP, 1); renderer.clear();
    renderer.setScissorTest(true);
    Object.keys(VPS).forEach((k) => {
      const r = rects[k]; if (!r) return;
      const cam = cams[k];
      if (k === 'board' && shakeT > 0) { shakeT -= dt; const f = fitView(k, cam.aspect, cam.fov); cam.position.copy(f.pos); cam.position.x += Math.sin(shakeT * 60) * 0.12; cam.lookAt(f.look); }
      renderer.setViewport(r.x, H - r.y - r.h, r.w, r.h);
      renderer.setScissor(r.x, H - r.y - r.h, r.w, r.h);
      renderer.render(scene, cam);
    });
    renderer.setScissorTest(false);
  }
  // ถ้าเฟรมใดผิดพลาด ให้วาดเฟรมต่อไปได้เสมอ (ไม่ให้ฉากค้างจนต้องเปิดแอปใหม่)
  function loop() {
    if (!alive) return;
    try { frame(); } catch (err) { console.error(err); }
    requestAnimationFrame(loop);
  }
  loop();
  // โหลดอาหารและตัวละคร Kenney เสร็จเมื่อไร ก็เปลี่ยนชิ้นที่วาดเองเป็นโมเดลจริง
  A.preloadFood().then(() => { if (state.order) { orderId = null; api.setState(state); } addDecor(); });
  // ลูกค้ารอให้ตัวละครโหลดเสร็จก่อนค่อยเดินเข้ามา (ไม่สลับตัวกลางทาง) · ถ้าโหลดไม่ได้จริง ๆ ใช้ตัวที่วาดเองแทน
  let charsDone = false, custWanted = false;
  A.preloadChars().then(() => { charsDone = true; if (custWanted) { custWanted = false; newCustomer(); } });

  const api = {
    // ตำแหน่งบนจอของชิ้น/โซน (ใช้ตรวจสอบ): ชิ้นบนรางดูจากกล้องราง ชิ้นในวงเล็บดูจากกล้องคำตอบ
    screenOf(key) {
      let p = null, k = 'board';
      if (pieces.has(key)) { p = pieces.get(key).position.clone(); if (pieces.get(key).userData.onBelt) k = 'belt'; }
      else { const z = zones.find((m) => m.userData.zone === key); if (z) { p = z.getWorldPosition(new THREE.Vector3()); if (key === 'pantry') k = 'belt'; } }
      const r = rects[k];
      if (!p || !r) return null;
      p.project(cams[k]);
      const cr = el.getBoundingClientRect();
      return { x: cr.left + r.x + (p.x + 1) / 2 * r.w, y: cr.top + r.y + (1 - p.y) / 2 * r.h };
    },
    on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); },
    setCanDrag(f) { canDrag = f; },
    setBeltSpeed(m) { beltMult = m; },
    relayout() { measure(); },
    setState({ order, selected }) {
      if (!order) return;
      state = { order, selected };
      if (order.id !== orderId) { orderId = order.id; rebuild(order); setBanner(order); }
      else {
        if (Object.keys(order.pantry || {}).some((k) => !pieces.has(k))) rebuild(order);
        layout();
      }
    },
    celebrate() { confetti.burst(new THREE.Vector3(0, 1, BOARD_Z + 0.5), 90); cheerT = 2.5; },
    // ลูกค้าและการส่งอาหาร
    newCustomer() { clearRider(); newCustomer(); },
    hasCustomer() { return custWanted || (!!D.cust && D.cPhase !== 'leave' && D.cPhase !== 'gone'); },
    deliver() { deliver(); },
    setResult(ok) { D.ok = !!ok; },
    shake() { shakeT = 0.4; },
    dispose() { alive = false; ro.disconnect(); renderer.dispose(); el.remove(); },
  };
  // ของตกแต่งที่จุดรับอาหาร (หม้อ เขียง มีด กระทะ)
  let decorDone = false;
  function addDecor() {
    if (decorDone) return; decorDone = true;
    [['pot-stew', 0.9, -2.0, -11.2, 0], ['cutting-board', 0.9, -1.0, -11.0, 0.3], ['knife-block', 0.55, -1.15, -11.55, 0], ['frying-pan', 0.9, 2.9, -12.3, -0.6]].forEach(([n, len, x, z, ry]) => {
      const m = A.food(n, len, false); if (!m) return; m.position.set(x, Y, z); m.rotation.y = ry; scene.add(m);
    });
  }
  fontWatchers.add(() => { if (state.order) { orderId = null; api.setState(state); } });
  container.__kitchen = api;
  return api;
}

// =====================================================================
// ภาพรวมทุกครัว (จอหน้าห้อง / หน้าชมการแข่งขัน)
// =====================================================================
export function createOverview(container) {
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  scene.background = skyTex();
  scene.fog = new THREE.Fog(SKY_FOG, 70, 160);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  addLights(scene, 0.8);
  const confetti = makeConfetti(scene);
  arenaFloor(scene, 40);
  // ลำแสงสปอตไลต์กวาดไปมา และอัฒจันทร์ (สร้างใหม่เมื่อจำนวนครัวเปลี่ยน)
  const beams = []; // ธีมกลางแจ้ง: ไม่ใช้ลำแสงสปอตไลต์
  let trees = null;
  let stands = null, standsKey = '';
  let cheerT = 0;

  const groups = new Map(); // teamId -> { g, orderId, slots, plates, served }
  const chefAnims = new Set();
  A.preloadChars([A.CHEF]).then(() => groups.forEach((info) => { info.membersKey = ''; }));
  let layoutInfo = { cols: 1, rows: 1, n: 0 };
  const SP = 9.5, OB_Z = -0.45;

  function buildTeam(t) {
    const g = new THREE.Group();
    // สถานีทำอาหาร: ฐานสีประจำผู้เล่น ท็อปสแตนเลส ขอบไฟ
    const base = box(8, 0.5, 7.6, t.color, 0.3); base.position.y = -0.3; g.add(base);
    const top = box(7.6, 0.1, 7.2, '#d8b07a', 0.2); top.material.roughness = 0.75; top.position.y = 0.0; g.add(top);
    const glowRim = box(8.3, 0.08, 7.9, t.color, 0.04); glowRim.material.emissive = new THREE.Color(t.color); glowRim.material.emissiveIntensity = 0.7; glowRim.position.y = -0.52; g.add(glowRim);
    const sign = standSign(`${t.emoji} ${t.name}`, 6, 1.1, { bg: t.color, fg: '#fff', font: 120 }); sign.position.set(0, 2.9, -3.9); g.add(sign);
    const info = { g, orderId: null, boardG: null, slots: {}, plates: [], served: 0, chefs: null, membersKey: '' };
    scene.add(g);
    return info;
  }
  // กระดานคำตอบย่อ: แสดงสิ่งที่ผู้เล่นเติมในวงเล็บอยู่ตอนนี้
  function buildBoard(info, order) {
    if (info.boardG) { info.g.remove(info.boardG); disposeTree(info.boardG); }
    const bg = new THREE.Group(); info.boardG = bg; info.g.add(bg);
    info.slots = {};
    const L = boardLayout(order.form || [], 7.0);
    const base = box(7.4, 0.22, 1.7, '#c08a58', 0.1); base.position.set(0, 0.12, OB_Z); bg.add(base);
    L.cells.forEach((c) => {
      if (c.o) { const br = labelPlane(c.o, c.w * 1.6, 1.4, { bg: null, fg: '#4a2c16', font: 230 }); br.position.set(c.x, 0.25, OB_Z); bg.add(br); return; }
      const w = c.k === 's' ? c.w : c.w - 0.06, d = c.k === 's' ? 0.8 : 1.2;
      const lab = labelPlane('', w, d, { bg: '#efe6d2', fg: '#343a40' }); lab.position.set(c.x, 0.25, OB_Z); bg.add(lab);
      info.slots[c.s] = { lab, w, d };
    });
  }
  function setChefs(info, members) {
    const key = members.map((m) => m.name + m.bot).join('|');
    if (key === info.membersKey) return;
    info.membersKey = key;
    if (info.chefs) { info.chefs.traverse((o) => chefAnims.delete(o)); info.g.remove(info.chefs); }
    const cg = new THREE.Group(); info.chefs = cg; info.g.add(cg);
    members.forEach((m, i) => {
      // เชฟ Kenney (ถ้าโหลดแล้ว) ไม่เช่นนั้นใช้ตัวที่วาดเอง
      const k = !m.bot && A.character(A.CHEF, 1.9);
      if (k) {
        k.userData.play('idle'); chefAnims.add(k);
        const nm = standSign(m.name, 1.75, 0.42, { bg: 'rgba(251,243,226,0.95)', fg: '#3b2a1a', font: 120, radius: 40, border: '#c49a6c' }); nm.position.y = 2.3; k.add(nm);
        k.position.set((i - (members.length - 1) / 2) * 1.85, 0, -2.7); k.userData.phase = 0; k.userData.kenney = true;
        cg.add(k); return;
      }
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.45, 4, 12), new THREE.MeshStandardMaterial({ color: m.bot ? '#adb5bd' : '#ffffff' }));
      body.position.y = 0.55; body.castShadow = true; c.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshStandardMaterial({ color: m.bot ? '#ced4da' : '#ffd8a8' }));
      head.position.y = 1.15; c.add(head);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.32, 14), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      hat.position.y = 1.5; c.add(hat);
      const nm = standSign(m.name, 1.75, 0.42, { bg: 'rgba(251,243,226,0.95)', fg: '#3b2a1a', font: 120, radius: 40, border: '#c49a6c' }); nm.position.y = 2.0; c.add(nm);
      c.position.set((i - (members.length - 1) / 2) * 1.85, 0, -2.7);
      c.userData.phase = Math.random() * 6;
      cg.add(c);
    });
  }
  function setPlates(info, served) {
    while (info.plates.length < Math.min(served, 14)) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.1, 24), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      p.castShadow = true;
      const n = info.plates.length;
      // วางจานเรียงด้านหน้า 2 แถว × 5 จาน เกินจากนั้นซ้อนขึ้นไป
      const slot = Math.min(n, 9), extra = Math.max(0, n - 9);
      p.userData.baseY = 0.12 + extra * 0.14; p.userData.drop = 1.2;
      // อาหารบนจาน: สลับของหวานกับของคาว
      const food = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: ['#40c057', '#f2b33d', '#c2410c', '#fffaf0', '#a63d23'][n % 5] }));
      food.position.y = 0.06; food.scale.y = 0.55; p.add(food);
      p.position.set(-3.0 + (slot % 5) * 1.05, p.userData.baseY + 1.2, 1.55 + Math.floor(slot / 5) * 1.0);
      info.g.add(p); info.plates.push(p);
    }
    if (!info.count) { info.count = labelPlane('', 1.6, 0.7, { bg: null, fg: '#e8590c', font: 150 }); info.count.position.set(2.85, 0.06, 2.05); info.g.add(info.count); }
    setPlaneText(info.count, `🍽️ ${served}`, 1.6, 0.7, { bg: null, fg: '#e8590c', font: 150 });
  }

  function resize() {
    const w = container.clientWidth || 600, h = container.clientHeight || 400;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  const clock = new THREE.Clock();
  let alive = true;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const { cols, rows } = layoutInfo;
    const wSpan = cols * SP, hSpan = rows * SP;
    const fov = camera.fov * Math.PI / 180;
    const distH = (hSpan * 0.68) / Math.tan(fov / 2);
    const distW = (wSpan * 0.68) / Math.tan(fov / 2) / camera.aspect;
    const dist = Math.max(distH, distW, 16);
    camera.position.set(Math.sin(t * 0.15) * 1.5, dist * 0.82, dist * 0.6);
    camera.lookAt(0, 0, 0.6);
    groups.forEach((info) => {
      info.plates.forEach((p) => { if (p.userData.drop > 0) { p.userData.drop = Math.max(0, p.userData.drop - dt * 3); p.position.y = p.userData.baseY + p.userData.drop; } });
      if (info.chefs) info.chefs.children.forEach((c) => { if (!c.userData.kenney) c.position.y = Math.abs(Math.sin(t * 3 + c.userData.phase)) * 0.12; });
      if (info.bump > 0) { info.bump -= dt; info.g.position.y = info.bump > 0 ? Math.sin(info.bump * 20) * 0.15 : 0; }
    });
    chefAnims.forEach((c) => c.userData.update(dt));
    confetti.update(dt);
    beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.5 + i * 2.1) * 0.35; b.rotation.x = Math.cos(t * 0.4 + i) * 0.2; });
    if (stands) stands.userData.update(t, cheerT > 0); if (cheerT > 0) cheerT -= dt;
    renderer.render(scene, camera);
  }
  function loop() {
    if (!alive) return;
    try { frame(); } catch (err) { console.error(err); }
    requestAnimationFrame(loop);
  }
  loop();
  renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

  const slotStyle = (it, savory) => (it.t === 's'
    ? { bg: it.v === '-' ? '#e03131' : '#1c7ed6', fg: '#ffffff', font: 190 }
    : { bg: savory ? '#ffc078' : '#b2f2bb', fg: '#343a40', font: 150 });
  let lastList = null;
  fontWatchers.add(() => { groups.forEach((info) => scene.remove(info.g)); groups.clear(); if (lastList) api.setTeams(lastList); });
  const api = {
    setTeams(list) {
      lastList = list;
      const n = list.length;
      const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * 1.3)))), rows = Math.max(1, Math.ceil(n / cols));
      layoutInfo = { cols, rows, n };
      const key = cols + 'x' + rows;
      if (key !== standsKey) {
        standsKey = key; if (stands) scene.remove(stands);
        const rad = Math.max(cols, rows) * SP / 2 + 4.5;
        stands = makeStands(rad, 5, Math.PI * 1.1, Math.PI / 2, 40); scene.add(stands);
        if (trees) { scene.remove(trees); disposeTree(trees); }
        trees = natureRing(scene, rad + 8, rad + 22, 60);
      }
      const ids = new Set(list.map((t) => t.id));
      groups.forEach((info, id) => { if (!ids.has(id)) { scene.remove(info.g); groups.delete(id); } });
      list.forEach((t, idx) => {
        let info = groups.get(t.id);
        if (!info) { info = buildTeam(t); groups.set(t.id, info); }
        const c = idx % cols, r = Math.floor(idx / cols);
        info.g.position.x = (c - (cols - 1) / 2) * SP;
        info.g.position.z = (r - (rows - 1) / 2) * SP;
        info.pos = info.g.position.clone();
        if (t.order && t.order.id !== info.orderId) { info.orderId = t.order.id; buildBoard(info, t.order); }
        if (t.order) {
          const at = placed(t.order), savory = t.order.menuType === 'savory';
          Object.entries(info.slots).forEach(([k, s]) => {
            const it = at[k];
            setPlaneText(s.lab, it ? fmtPiece(it) : '', s.w, s.d, it ? slotStyle(it, savory) : { bg: '#efe6d2', fg: '#343a40' });
          });
        }
        setChefs(info, t.members || []);
        if (t.served !== info.served) { info.served = t.served; setPlates(info, t.served || 0); }
      });
    },
    celebrate(teamId, big = false) {
      const info = groups.get(teamId); if (!info) return;
      confetti.burst(info.g.position.clone().add(new THREE.Vector3(0, 1.5, 0)), big ? 140 : 70); cheerT = big ? 4 : 2.5;
    },
    shake(teamId) { const info = groups.get(teamId); if (info) info.bump = 0.5; },
    dispose() { alive = false; ro.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
  return api;
}
