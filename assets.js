// assets.js — โหลดโมเดล 3 มิติจาก Kenney (Food Kit และ Mini Characters, สัญญาอนุญาต CC0)
// โหลดครั้งเดียวแล้วเก็บไว้ ใช้ซ้ำด้วยการโคลน · ถ้ายังโหลดไม่เสร็จ เกมจะใช้รูปทรงที่วาดเองแทนชั่วคราว
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const promises = {}, ready = {};
const onReady = new Set();

function load(path) {
  if (!promises[path]) {
    promises[path] = new Promise((res) => loader.load(path, (g) => { ready[path] = g; res(g); onReady.forEach((f) => f(path)); }, undefined, (e) => { console.warn('โหลดโมเดลไม่ได้', path, e); res(null); }));
  }
  return promises[path];
}
// แจ้งเมื่อโมเดลใดโหลดเสร็จ (ใช้สร้างชิ้นใหม่ด้วยโมเดลจริง)
export function whenLoaded(f) { onReady.add(f); return () => onReady.delete(f); }

// ---------- อาหาร (เอกนาม) ----------
// ของหวาน: x² = เค้ก · x = ไอศกรีมแท่ง · ค่าคงตัว = โดนัท
// ของคาว:  x² = พิซซ่า · x = ฮอตดอก · ค่าคงตัว = ซูชิ
export const FOOD = { sweet: { 2: 'cake', 1: 'popsicle', 0: 'donut' }, savory: { 2: 'pizza', 1: 'hot-dog', 0: 'sushi-salmon' } };
export const PROPS = ['plate', 'styrofoam-dinner', 'pot-stew', 'frying-pan', 'knife-block', 'cutting-board'];
const foodPath = (n) => `assets/food/${n}.glb`;
export function preloadFood() {
  return Promise.all([...Object.values(FOOD.sweet), ...Object.values(FOOD.savory), ...PROPS].map((n) => load(foodPath(n))));
}
// วางโมเดลให้นอนราบ ยาวตามแกน x ฐานอยู่ที่ y = 0 และย่อ/ขยายให้ยาวเท่า len
function normalize(obj, len, lieFlat = true) {
  const g = new THREE.Group();
  g.add(obj);
  let size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  if (lieFlat && size.y > Math.max(size.x, size.z) * 1.2) { obj.rotation.z = Math.PI / 2; obj.updateMatrixWorld(true); size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()); }
  if (size.z > size.x * 1.15) { obj.rotation.y = Math.PI / 2; obj.updateMatrixWorld(true); }
  const b = new THREE.Box3().setFromObject(obj);
  size = b.getSize(new THREE.Vector3());
  const k = len / Math.max(size.x, size.z, 0.001);
  obj.scale.multiplyScalar(k);
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj), c = b2.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
  g.userData.height = b2.max.y - b2.min.y;
  return g;
}
const prep = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
// คืนโมเดลที่พร้อมใช้ หรือ null ถ้ายังโหลดไม่เสร็จ
export function food(name, len, lieFlat = true) {
  const g = ready[foodPath(name)]; if (!g) return null;
  return normalize(prep(g.scene.clone(true)), len, lieFlat);
}
export const foodName = (p, savory) => FOOD[savory ? 'savory' : 'sweet'][Math.min(2, p)];

// ---------- ตัวละคร ----------
export const CUSTOMERS = ['character-female-b', 'character-female-c', 'character-female-f', 'character-male-a', 'character-male-f'];
export const RIDER = 'character-worker', CHEF = 'character-female-e';
const charPath = (n) => `assets/chars/${n}.glb`;
export function preloadChars(names = [...CUSTOMERS, RIDER]) { return Promise.all(names.map((n) => load(charPath(n)))); }
export function charReady(name) { return !!ready[charPath(name)]; }
// ตัวละครพร้อมท่าทาง: play('walk' | 'idle' | 'emote-yes' | 'emote-no' | 'drive' | 'holding-both' ...)
export function character(name, height = 2.4) {
  const g = ready[charPath(name)]; if (!g) return null;
  const obj = prep(SkeletonUtils.clone(g.scene));
  const wrap = new THREE.Group(); wrap.add(obj);
  const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  obj.scale.multiplyScalar(height / Math.max(size.y, 0.001));
  const mixer = new THREE.AnimationMixer(obj);
  let cur = null;
  wrap.userData.play = (clip, { once = false, fade = 0.2 } = {}) => {
    const c = THREE.AnimationClip.findByName(g.animations, clip); if (!c) return;
    const a = mixer.clipAction(c);
    if (cur === a && !once) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once;
    if (cur && cur !== a) cur.crossFadeTo(a, fade, false);
    a.play(); cur = a;
  };
  wrap.userData.update = (dt) => mixer.update(dt);
  return wrap;
}
