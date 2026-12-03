// kitchen3d.js — ฉาก 3 มิติของครัว (Three.js)
// createKitchen  : ครัวของทีมบนเครื่องนักเรียน (ลาก/แตะวัตถุดิบได้)
// createOverview : ครัวทุกทีมบนจอหน้าห้อง
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fmtCard, parseTerm, fmtTerm } from './engine.js';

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
  mesh.material.map = labelTex(text, { w: Math.round(256 * Math.max(1, ratio)), h: Math.round(256 * Math.max(1, 1 / ratio)), ...opt });
  mesh.material.needsUpdate = true;
}
function standSign(text, w, h, opt) {
  const tex = labelTex(text, { w: Math.round(256 * w / h), h: 256, ...opt });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
}
const box = (w, h, d, color, r = 0.08) => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  m.castShadow = true; m.receiveShadow = true; return m;
};

// ขนาดและสีของวัตถุดิบ: x² เป็นแผ่นใหญ่ x เป็นแท่ง ค่าคงตัวเป็นก้อนเล็ก
const PIECE = { 2: [1.5, 1.5], 1: [1.5, 0.62], 0: [0.75, 0.75] };
const pieceColor = (t) => (t.k < 0 ? ['#ff6b6b', '#ff8787', '#ffa8a8'][2 - t.p] : ['#8ce99a', '#ffe066', '#ffb347'][t.p]);
function makePiece(item) {
  const [w, d] = PIECE[item.p];
  const g = new THREE.Group();
  const body = box(w, 0.3, d, pieceColor(item), 0.1);
  g.add(body);
  const neg = item.k < 0;
  const lab = labelPlane(fmtCard(item), w * 0.94, d * 0.94, { bg: null, fg: neg ? '#ffffff' : '#343a40', font: 150 });
  lab.position.y = 0.16;
  g.add(lab);
  g.userData.body = body;
  return g;
}

function makeRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);
  return renderer;
}
function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe3c2, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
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

// =====================================================================
// ครัวของทีม (เครื่องนักเรียน)
// =====================================================================
// ผังครัวแบบแคบและลึก เพื่อให้เห็นชัดบนมือถือแนวตั้ง
const SHELF_Z = -6.05, PASS_Z = -2.45, CS = 2.0;
const SHELF_SLOTS = [];
[-7.75, -6.05, -4.35].forEach((z) => [-2.1, 0, 2.1].forEach((x) => SHELF_SLOTS.push([x, z])));

export function createKitchen(container) {
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#fff4e6');
  scene.fog = new THREE.Fog('#fff4e6', 30, 60);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  addLights(scene);
  const confetti = makeConfetti(scene);

  // เคาน์เตอร์และพื้นที่ต่าง ๆ
  const counter = box(9, 0.4, 17, '#f8f1e7', 0.15); counter.position.set(0, -0.35, -2.6); scene.add(counter);
  const shelf = box(7.4, 0.2, 5.4, '#c8935f', 0.08); shelf.position.set(0, -0.08, SHELF_Z); scene.add(shelf);
  fontsReady.then(() => { const shelfSign = standSign('🧺 ชั้นวัตถุดิบ', 3.2, 0.8, { bg: '#8d5a2b', fg: '#fff', font: 110 }); shelfSign.position.set(0, 0.6, -8.95); scene.add(shelfSign); });
  const pass = box(7.4, 0.14, 1.6, '#dee2e6', 0.06); pass.position.set(0, -0.1, PASS_Z); scene.add(pass);
  fontsReady.then(() => { const passSign = labelPlane('⬇ ช่องส่งของ ⬇', 4.2, 0.8, { bg: null, fg: '#adb5bd', font: 130 }); passSign.position.set(0, 0.0, PASS_Z); scene.add(passSign); });

  const zones = [];
  const zoneMat = new THREE.MeshBasicMaterial({ visible: false });
  const addZone = (w, d, x, z, key) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), zoneMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); m.userData.zone = key; scene.add(m); zones.push(m); return m; };
  addZone(7.4, 5.4, 0, SHELF_Z, 'pantry');
  addZone(7.4, 1.6, 0, PASS_Z, 'counter');

  let trayGroup = null, cellZones = [], tags = {}, cellCenters = {}, cellMeshes = {};
  const pieces = new Map(); // id -> group
  let state = { order: null, headers: {}, selected: null };
  let orderId = null;
  const handlers = {};
  const emit = (ev, ...a) => (handlers[ev] || []).forEach((f) => f(...a));

  function buildTray(order) {
    if (trayGroup) { scene.remove(trayGroup); cellZones.forEach((z) => { const i = zones.indexOf(z); if (i >= 0) zones.splice(i, 1); }); }
    trayGroup = new THREE.Group(); scene.add(trayGroup);
    cellZones = []; tags = {}; cellCenters = {}; cellMeshes = {};
    const { nr, nc } = order;
    const TZ = nr === 2 ? 1.55 : 0.85;
    const left = -nc * CS / 2, top = TZ - nr * CS / 2;
    const base = box(nc * CS + 0.5, 0.3, nr * CS + 0.5, '#343a40', 0.15); base.position.set(0, -0.05, TZ); trayGroup.add(base);
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const x = left + CS * (j + 0.5), z = top + CS * (i + 0.5);
      const cell = box(CS - 0.18, 0.08, CS - 0.18, '#f1f3f5', 0.08); cell.position.set(x, 0.12, z); trayGroup.add(cell);
      cellMeshes[`${i}-${j}`] = cell;
      const zm = new THREE.Mesh(new THREE.PlaneGeometry(CS - 0.1, CS - 0.1), zoneMat); zm.rotation.x = -Math.PI / 2; zm.position.set(x, 0.2, z); zm.userData.zone = `cell:${i}-${j}`;
      trayGroup.add(zm); zones.push(zm); cellZones.push(zm);
      cellCenters[`${i}-${j}`] = [x, z];
    }
    const mkTag = (key, x, z, w, d) => {
      const t = box(w, 0.22, d, '#ffffff', 0.1); t.position.set(x, 0.0, z); t.userData.header = key; trayGroup.add(t);
      const lab = labelPlane('?', w * 0.92, d * 0.92, { bg: null, fg: '#1c7ed6', font: 140 }); lab.position.set(x, 0.12, z); lab.userData.header = key; trayGroup.add(lab);
      tags[key] = { body: t, lab, w: w * 0.92, d: d * 0.92 };
    };
    for (let i = 0; i < nr; i++) mkTag('r' + i, left - 0.95, top + CS * (i + 0.5), 1.35, 1.1);
    for (let j = 0; j < nc; j++) mkTag('c' + j, left + CS * (j + 0.5), top - 0.62, 1.6, 0.85);
    const times = labelPlane('×', 0.6, 0.6, { bg: null, fg: '#868e96', font: 200 }); times.position.set(left - 0.95, 0.05, top - 0.62); trayGroup.add(times);
  }

  function rebuild(order) {
    pieces.forEach((g) => scene.remove(g)); pieces.clear();
    buildTray(order);
    Object.entries(order.pantry).forEach(([id, it]) => {
      const g = makePiece(it); g.userData.itemId = id;
      g.traverse((o) => { o.userData.itemId = id; });
      scene.add(g); pieces.set(id, g);
    });
    layout(true);
  }

  function targetFor(id, it, ids) {
    if (it.loc && it.loc.startsWith('cell:')) { const c = cellCenters[it.loc.slice(5)]; if (c) return [c[0], 0.3, c[1]]; }
    if (it.loc === 'counter') {
      const onCounter = ids.filter((k) => state.order.pantry[k].loc === 'counter');
      const n = onCounter.length, i = onCounter.indexOf(id);
      if (n <= 4) return [(i - (n - 1) / 2) * 1.75, 0.15, PASS_Z];
      const row = i < 4 ? 0 : 1, m = row ? n - 4 : 4, c = row ? i - 4 : i;
      return [(c - (m - 1) / 2) * 1.45, 0.15, PASS_Z - 0.4 + row * 0.8];
    }
    const idx = ids.indexOf(id) % SHELF_SLOTS.length;
    return [SHELF_SLOTS[idx][0], 0.15, SHELF_SLOTS[idx][1]];
  }
  function layout(snap = false) {
    if (!state.order) return;
    const ids = Object.keys(state.order.pantry);
    ids.forEach((id) => {
      const g = pieces.get(id); if (!g || g === drag?.g) return;
      const it = state.order.pantry[id];
      const [x, y, z] = targetFor(id, it, ids);
      const sel = state.selected === id;
      g.userData.target = new THREE.Vector3(x, y + (sel ? 0.55 : 0), z);
      const crowded = it.loc === 'counter' && ids.filter((k) => state.order.pantry[k].loc === 'counter').length > 4;
      g.userData.scale = crowded ? 0.6 : 1;
      g.userData.body.material.emissive = new THREE.Color(sel ? '#ffd43b' : '#000000');
      g.userData.body.material.emissiveIntensity = sel ? 0.45 : 0;
      if (snap) { g.position.copy(g.userData.target); g.scale.setScalar(g.userData.scale); }
    });
  }
  function setHeaders(headers) {
    Object.entries(tags).forEach(([key, t]) => {
      const term = parseTerm(headers?.[key]);
      setPlaneText(t.lab, term ? fmtTerm(term) : '?', t.w, t.d, { bg: null, fg: term ? '#1864ab' : '#adb5bd', font: 140 });
    });
  }

  // ---------- กล้อง ----------
  // แต่ละมุมมองกำหนดความกว้าง (W) และความลึก (D) ที่ต้องเห็นทั้งหมด กล้องจะถอยให้พอดีจอทุกขนาด
  const VIEWS = {
    all: { look: [0, 0, -2.9], dir: [0, 1, 0.5], W: 8.6, D: 13.5 },
    pantry: { look: [0, 0, -4.7], dir: [0, 1, 0.42], W: 7.8, D: 7.6 },
    tray: { look: [0, 0, 0.2], dir: [0, 1, 0.22], W: 7.6, D: 7.4 },
  };
  let view = 'all';
  const camPos = new THREE.Vector3(0, 20, 10), camLook = new THREE.Vector3(0, 0, -2.9);
  function desired() {
    const v = VIEWS[view] || VIEWS.all;
    const look = new THREE.Vector3(...v.look);
    const dir = new THREE.Vector3(...v.dir).normalize();
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * (camera.aspect || 1));
    const tilt = Math.abs(dir.y); // ความลึกบนพื้นจะดูสั้นลงตามมุมกล้อง
    const dist = Math.max((v.W / 2) / Math.tan(hf), (v.D * tilt / 2) / Math.tan(vf)) * 1.04;
    return { pos: look.clone().add(dir.multiplyScalar(dist)), look };
  }
  function resize() {
    const w = container.clientWidth || 300, h = container.clientHeight || 300;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  { const d = desired(); camPos.copy(d.pos); camLook.copy(d.look); }

  // ---------- การลากและแตะ ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
  let drag = null;
  let canDrag = () => false;
  const setNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const hitPiece = () => { const hs = ray.intersectObjects([...pieces.values()], true); return hs.length ? hs[0].object.userData.itemId : null; };
  const hitZone = () => { const hs = ray.intersectObjects(zones, false); const cell = hs.find((h) => h.object.userData.zone.startsWith('cell:')); return (cell || hs[0])?.object.userData.zone || null; };
  const hitHeader = () => { if (!trayGroup) return null; const hs = ray.intersectObjects(trayGroup.children, false); const h = hs.find((x) => x.object.userData.header); return h ? h.object.userData.header : null; };
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    setNdc(e);
    const id = hitPiece();
    if (id && canDrag(id)) {
      drag = { id, g: pieces.get(id), x: e.clientX, y: e.clientY, moved: false };
      el.setPointerCapture(e.pointerId);
      return;
    }
    const hk = hitHeader();
    if (hk) { emit('tapHeader', hk); return; }
    if (id) { emit('tapPiece', id); return; }
    const z = hitZone();
    if (z) emit('tapZone', z);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
    if (!drag.moved) return;
    setNdc(e);
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(dragPlane, p)) { drag.g.position.set(p.x, 0.9, p.z); }
    const z = hitZone();
    Object.entries(cellMeshes).forEach(([k, m]) => m.material.color.set(z === 'cell:' + k ? '#d3f9d8' : '#f1f3f5'));
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    Object.values(cellMeshes).forEach((m) => m.material.color.set('#f1f3f5'));
    if (d.moved) { setNdc(e); const z = hitZone(); if (z) emit('drop', d.id, z); }
    else emit('tapPiece', d.id);
    layout();
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);

  // ---------- วนเรนเดอร์ ----------
  const clock = new THREE.Clock();
  let alive = true, shakeT = 0;
  function loop() {
    if (!alive) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const d = desired();
    camPos.lerp(d.pos, 0.08); camLook.lerp(d.look, 0.08);
    camera.position.copy(camPos);
    if (shakeT > 0) { shakeT -= dt; camera.position.x += Math.sin(shakeT * 60) * 0.12; }
    camera.lookAt(camLook);
    pieces.forEach((g) => {
      if (g === drag?.g || !g.userData.target) return;
      g.position.lerp(g.userData.target, 0.22);
      const s = g.scale.x + ((g.userData.scale || 1) - g.scale.x) * 0.2; g.scale.setScalar(s);
    });
    if (state.selected && pieces.get(state.selected)) pieces.get(state.selected).rotation.y = Math.sin(clock.elapsedTime * 5) * 0.06;
    confetti.update(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();

  const api = {
    // ตำแหน่งบนจอของวัตถุดิบ/โซน/ป้าย (ใช้ตรวจสอบและช่วยแนะนำ)
    screenOf(key) {
      let p = null;
      if (pieces.has(key)) p = pieces.get(key).position.clone();
      else if (tags[key]) p = tags[key].body.position.clone();
      else { const z = zones.find((m) => m.userData.zone === key); if (z) p = z.getWorldPosition(new THREE.Vector3()); }
      if (!p) return null;
      camera.position.copy(camPos); camera.lookAt(camLook); camera.updateMatrixWorld();
      p.project(camera);
      const r = el.getBoundingClientRect();
      return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
    },
    on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); },
    setCanDrag(f) { canDrag = f; },
    setView(v) { view = v; },
    getView() { return view; },
    setState({ order, headers, selected }) {
      if (!order) return;
      state = { order, headers: headers || {}, selected };
      if (order.id !== orderId) { orderId = order.id; rebuild(order); }
      else {
        // กรณีวัตถุดิบเปลี่ยน (ไม่น่าเกิด) ให้สร้างใหม่
        if (Object.keys(order.pantry).some((k) => !pieces.has(k))) rebuild(order);
        layout();
      }
      setHeaders(state.headers);
    },
    celebrate() { confetti.burst(new THREE.Vector3(0, 1, 1.5), 90); },
    shake() { shakeT = 0.4; },
    dispose() { alive = false; ro.disconnect(); renderer.dispose(); el.remove(); },
  };
  fontWatchers.add(() => { if (state.order) { orderId = null; api.setState(state); } });
  container.__kitchen = api;
  return api;
}

// =====================================================================
// ภาพรวมทุกทีม (จอหน้าห้อง)
// =====================================================================
const OCS = 1.55;
export function createOverview(container) {
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1f1b2e');
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  addLights(scene);
  const confetti = makeConfetti(scene);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(80, 48), new THREE.MeshStandardMaterial({ color: '#2b2540' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.6; floor.receiveShadow = true; scene.add(floor);

  const groups = new Map(); // teamId -> { g, orderId, cells, tags, plates, served }
  let layoutInfo = { cols: 1, rows: 1, n: 0 };
  const SP = 9.5;

  function buildTeam(t) {
    const g = new THREE.Group();
    const base = box(8, 0.5, 7.6, t.color, 0.3); base.position.y = -0.3; g.add(base);
    const top = box(7.4, 0.1, 7.0, '#fff8f0', 0.2); top.position.y = 0.0; g.add(top);
    const sign = standSign(`${t.emoji} ${t.name}`, 6, 1.1, { bg: t.color, fg: '#fff', font: 120 }); sign.position.set(0, 2.9, -3.9); g.add(sign);
    const info = { g, orderId: null, trayG: null, cells: {}, tags: {}, plates: [], served: 0, chefs: null, membersKey: '' };
    scene.add(g);
    return info;
  }
  function buildTray(info, order) {
    if (info.trayG) info.g.remove(info.trayG);
    const tg = new THREE.Group(); info.trayG = tg; info.g.add(tg);
    info.cells = {}; info.tags = {};
    const { nr, nc } = order;
    const left = -nc * OCS / 2 - 0.6, TZ = 0.4, top = TZ - nr * OCS / 2;
    const base = box(nc * OCS + 0.35, 0.22, nr * OCS + 0.35, '#343a40', 0.1); base.position.set(left + nc * OCS / 2, 0.12, TZ); tg.add(base);
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const x = left + OCS * (j + 0.5), z = top + OCS * (i + 0.5);
      const lab = labelPlane('', OCS - 0.14, OCS - 0.14, { bg: '#f1f3f5', fg: '#343a40' }); lab.position.set(x, 0.25, z); tg.add(lab);
      info.cells[`${i}-${j}`] = lab;
    }
    for (let i = 0; i < nr; i++) { const l = labelPlane('?', 1.0, 0.8, { bg: '#ffffff', fg: '#1864ab' }); l.position.set(left - 0.65, 0.2, top + OCS * (i + 0.5)); tg.add(l); info.tags['r' + i] = l; }
    for (let j = 0; j < nc; j++) { const l = labelPlane('?', 1.2, 0.6, { bg: '#ffffff', fg: '#1864ab' }); l.position.set(left + OCS * (j + 0.5), 0.2, top - 0.5); tg.add(l); info.tags['c' + j] = l; }
  }
  function setChefs(info, members) {
    const key = members.map((m) => m.name + m.bot).join('|');
    if (key === info.membersKey) return;
    info.membersKey = key;
    if (info.chefs) info.g.remove(info.chefs);
    const cg = new THREE.Group(); info.chefs = cg; info.g.add(cg);
    members.forEach((m, i) => {
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.45, 4, 12), new THREE.MeshStandardMaterial({ color: m.bot ? '#adb5bd' : '#ffffff' }));
      body.position.y = 0.55; body.castShadow = true; c.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshStandardMaterial({ color: m.bot ? '#ced4da' : '#ffd8a8' }));
      head.position.y = 1.15; c.add(head);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.32, 14), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      hat.position.y = 1.5; c.add(hat);
      const nm = standSign(m.name, 1.75, 0.42, { bg: 'rgba(0,0,0,0.6)', fg: '#fff', font: 120, radius: 40 }); nm.position.y = 2.0; c.add(nm);
      c.position.set((i - (members.length - 1) / 2) * 1.85, 0, -2.7);
      c.userData.phase = Math.random() * 6;
      cg.add(c);
    });
  }
  function setPlates(info, served) {
    while (info.plates.length < Math.min(served, 14)) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.5, 0.12, 24), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      p.castShadow = true;
      const n = info.plates.length;
      p.userData.baseY = 0.12 + n * 0.14; p.userData.drop = 1.2;
      p.position.set(2.75, p.userData.baseY + 1.2, 1.6);
      info.g.add(p); info.plates.push(p);
    }
    if (!info.count) { info.count = labelPlane('', 1.6, 0.7, { bg: null, fg: '#e8590c', font: 150 }); info.count.position.set(2.75, 0.05, 2.75); info.g.add(info.count); }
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
  function loop() {
    if (!alive) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const { cols, rows } = layoutInfo;
    const wSpan = cols * SP, hSpan = rows * SP;
    const fov = camera.fov * Math.PI / 180;
    const distH = (hSpan * 0.6) / Math.tan(fov / 2);
    const distW = (wSpan * 0.6) / Math.tan(fov / 2) / camera.aspect;
    const dist = Math.max(distH, distW, 16);
    camera.position.set(Math.sin(t * 0.15) * 1.5, dist * 0.82, dist * 0.6);
    camera.lookAt(0, 0, 0.6);
    groups.forEach((info) => {
      info.plates.forEach((p) => { if (p.userData.drop > 0) { p.userData.drop = Math.max(0, p.userData.drop - dt * 3); p.position.y = p.userData.baseY + p.userData.drop; } });
      if (info.chefs) info.chefs.children.forEach((c) => { c.position.y = Math.abs(Math.sin(t * 3 + c.userData.phase)) * 0.12; });
      if (info.bump > 0) { info.bump -= dt; info.g.position.y = info.bump > 0 ? Math.sin(info.bump * 20) * 0.15 : 0; }
    });
    confetti.update(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();

  let lastList = null;
  fontWatchers.add(() => { groups.forEach((info) => scene.remove(info.g)); groups.clear(); if (lastList) api.setTeams(lastList); });
  const api = {
    setTeams(list) {
      lastList = list;
      const n = list.length;
      const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * 1.3)))), rows = Math.max(1, Math.ceil(n / cols));
      layoutInfo = { cols, rows, n };
      const ids = new Set(list.map((t) => t.id));
      groups.forEach((info, id) => { if (!ids.has(id)) { scene.remove(info.g); groups.delete(id); } });
      list.forEach((t, idx) => {
        let info = groups.get(t.id);
        if (!info) { info = buildTeam(t); groups.set(t.id, info); }
        const c = idx % cols, r = Math.floor(idx / cols);
        info.g.position.x = (c - (cols - 1) / 2) * SP;
        info.g.position.z = (r - (rows - 1) / 2) * SP;
        info.pos = info.g.position.clone();
        if (t.order && t.order.id !== info.orderId) { info.orderId = t.order.id; buildTray(info, t.order); }
        if (t.order) {
          const filled = {};
          Object.values(t.order.pantry || {}).forEach((it) => { if (it.loc?.startsWith('cell:')) filled[it.loc.slice(5)] = it; });
          Object.entries(info.cells).forEach(([k, m]) => {
            const it = filled[k];
            setPlaneText(m, it ? fmtCard(it) : '', OCS - 0.14, OCS - 0.14, it ? { bg: pieceColor(it), fg: it.k < 0 ? '#fff' : '#343a40' } : { bg: '#f1f3f5', fg: '#343a40' });
          });
          Object.entries(info.tags).forEach(([k, m]) => {
            const term = parseTerm(t.headers?.[k]);
            const isRow = k[0] === 'r';
            setPlaneText(m, term ? fmtTerm(term) : '?', isRow ? 1.0 : 1.2, isRow ? 0.8 : 0.6, { bg: '#ffffff', fg: term ? '#1864ab' : '#adb5bd' });
          });
        }
        setChefs(info, t.members || []);
        if (t.served !== info.served) { info.served = t.served; setPlates(info, t.served || 0); }
      });
    },
    celebrate(teamId, big = false) {
      const info = groups.get(teamId); if (!info) return;
      confetti.burst(info.g.position.clone().add(new THREE.Vector3(0, 1.5, 0)), big ? 140 : 70);
    },
    shake(teamId) { const info = groups.get(teamId); if (info) info.bump = 0.5; },
    dispose() { alive = false; ro.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
  return api;
}
