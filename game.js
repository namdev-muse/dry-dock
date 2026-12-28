// The Dry Dock v0.5.0 — browser shell: Three.js dawn harbour
// scene, harbour-ledger UI, Web Audio, particles. All rules
// live in physics.js (pure sim); this file only animates them.
import * as THREE from 'three';
import {
  VERSION, ROMAN, LEVELS, createState, applyAction, levelAt,
  rankFor, isSilted, isLeakCell, tideIn, tideNext, leakIn,
} from './physics.js?v=0.5.0';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SAVE_KEY = 'dry-dock-save-v1';
let save = { unlocked: 1, ranks: {}, sound: true, volume: 0.7, shake: false, flash: false };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = { ...save, ...JSON.parse(raw) };
} catch { /* private mode */ }
if (params.get('unlock') === '1') save.unlocked = LEVELS.length;
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

// ---------------- audio ----------------
let actx = null;
function audio() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type = 'sine', gain = 0.16, slide = 0) {
  if (!save.sound) return;
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain * save.volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function splash(dur = 0.28, gain = 0.12, freq = 700) {
  if (!save.sound) return;
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq, t);
  filter.frequency.exponentialRampToValueAtTime(freq * 0.35, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain * save.volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
}
const sfx = {
  raise: () => { splash(0.35, 0.14, 900); tone(392, 0.22, 'sine', 0.08, 160); },
  lower: () => { splash(0.35, 0.13, 520); tone(330, 0.24, 'sine', 0.08, -120); },
  move: () => { splash(0.4, 0.11, 640); tone(196, 0.3, 'triangle', 0.07, 40); },
  denied: () => tone(118, 0.2, 'square', 0.06, -30),
  select: () => tone(660, 0.07, 'sine', 0.05),
  win: () => [523, 659, 784, 1047].forEach((f, i) =>
    setTimeout(() => tone(f, 0.42, 'triangle', 0.13), i * 130)),
  lose: () => [392, 330, 262].forEach((f, i) =>
    setTimeout(() => tone(f, 0.45, 'triangle', 0.11), i * 180)),
};

// ---------------- renderer / scene ----------------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  $('banner').textContent = 'The harbour glass fogged over — reload to clear it.';
  $('banner').classList.remove('hidden');
});

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6cf9e);
scene.fog = new THREE.Fog(0xf0cda2, 55, 130);
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 260);

const hemi = new THREE.HemisphereLight(0xffe8c8, 0x4a6a72, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd09a, 2.6);
// Dawn sun in the south-east: warehouse fronts and the quay
// face the camera lit, not as black slabs (M5).
sun.position.set(24, 21, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
sun.shadow.camera.top = 26; sun.shadow.camera.bottom = -26;
sun.shadow.camera.far = 90;
sun.shadow.bias = -0.0006;
scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fd8d2, 0.8);
rim.position.set(-20, 12, 24);
scene.add(rim);

let trauma = 0;
function addTrauma(n) { if (!save.shake) trauma = Math.min(1, trauma + n); }

// ---------------- procedural textures ----------------
function canvasTexture(draw, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let seed = 1234567;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const stoneTex = canvasTexture((g, s) => {
  g.fillStyle = '#5d6a72'; g.fillRect(0, 0, s, s);
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y = (r * s) / rows;
    const off = r % 2 ? s / 6 : 0;
    for (let cx = -1; cx < 4; cx++) {
      const x = cx * (s / 3) + off;
      const shade = 88 + Math.floor(rnd() * 34);
      g.fillStyle = `rgb(${shade - 8},${shade + 4},${shade + 14})`;
      g.fillRect(x + 3, y + 3, s / 3 - 6, s / rows - 6);
      g.fillStyle = 'rgba(255,240,210,.14)';
      g.fillRect(x + 3, y + 3, s / 3 - 6, 5);
    }
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(30,40,46,.25)' : 'rgba(230,220,195,.16)';
    g.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
});
const quayTex = canvasTexture((g, s) => {
  g.fillStyle = '#7d8a8d'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) {
    const shade = 112 + Math.floor(rnd() * 46);
    g.fillStyle = `rgb(${shade},${shade + 8},${shade + 13})`;
    g.fillRect(rnd() * s, rnd() * s, 3, 3);
  }
  g.strokeStyle = 'rgba(24,32,38,.55)'; g.lineWidth = 4;
  g.strokeRect(0, 0, s, s);
  g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s);
  g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
});
const plankTex = canvasTexture((g, s) => {
  g.fillStyle = '#7a5a3c'; g.fillRect(0, 0, s, s);
  for (let p = 0; p < 5; p++) {
    const y = (p * s) / 5;
    const shade = 104 + Math.floor(rnd() * 30);
    g.fillStyle = `rgb(${shade + 18},${shade - 12},${shade - 48})`;
    g.fillRect(0, y + 2, s, s / 5 - 4);
    g.strokeStyle = 'rgba(60,38,20,.5)';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      const gy = y + 4 + rnd() * (s / 5 - 8);
      g.moveTo(0, gy); g.bezierCurveTo(s * 0.3, gy + 3, s * 0.7, gy - 3, s, gy);
      g.stroke();
    }
  }
});
const roofTex = canvasTexture((g, s) => {
  g.fillStyle = '#5a4a52'; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 7; r++) {
    for (let cx = 0; cx < 7; cx++) {
      const shade = 78 + Math.floor(rnd() * 26);
      g.fillStyle = `rgb(${shade + 16},${shade - 4},${shade + 2})`;
      g.fillRect(cx * (s / 7) + 2, r * (s / 7) + 2, s / 7 - 4, s / 7 - 3);
    }
  }
});

const seaTex = canvasTexture((g, s) => {
  g.fillStyle = '#1d6a72'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(190,238,230,${0.12 + rnd() * 0.3})`;
    g.lineWidth = 2 + rnd() * 2;
    const y = rnd() * s, x = rnd() * s, len = 26 + rnd() * 70;
    g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + len*0.3, y - 4, x + len*0.7, y + 4, x + len, y);
    g.stroke();
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,220,170,.14)' : 'rgba(10,50,58,.22)';
    g.fillRect(rnd()*s, rnd()*s, 3, 2);
  }
});
seaTex.repeat.set(6, 6);
const MAT = {
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x64737c, roughness: 0.95 }),
  capStone: new THREE.MeshStandardMaterial({ color: 0x828f86, roughness: 0.92 }),
  quay: new THREE.MeshStandardMaterial({ map: quayTex, roughness: 1 }),
  water: new THREE.MeshStandardMaterial({
    color: 0x1e7a78, roughness: 0.22, metalness: 0.05,
    transparent: true, opacity: 0.9, emissive: 0x0b3538, emissiveIntensity: 0.55,
  }),
  sea: new THREE.MeshStandardMaterial({
    map: seaTex, color: 0xbfe0da, roughness: 0.3, transparent: true, opacity: 0.96,
    emissive: 0x103f42, emissiveIntensity: 0.35,
  }),
  hull: new THREE.MeshStandardMaterial({ color: 0xc0452c, roughness: 0.55 }),
  hullDark: new THREE.MeshStandardMaterial({ color: 0x6e281a, roughness: 0.7 }),
  deck: new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.9 }),
  cabin: new THREE.MeshStandardMaterial({ color: 0xf0e3c4, roughness: 0.85 }),
  roof: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 }),
  timber: new THREE.MeshStandardMaterial({ color: 0x5d4630, roughness: 0.92 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x333d44, roughness: 0.55, metalness: 0.55 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc99a3c, roughness: 0.35, metalness: 0.7 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 1 }),
  silt: new THREE.MeshStandardMaterial({ color: 0xc2a06b, roughness: 1 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf6ecd4, roughness: 0.9 }),
  lampGlow: new THREE.MeshBasicMaterial({ color: 0xffd98a }),
  pipOn: new THREE.MeshStandardMaterial({
    color: 0x2b918a, emissive: 0x1fbfb2, emissiveIntensity: 0.9, roughness: 0.4,
  }),
  pipOff: new THREE.MeshStandardMaterial({ color: 0x39444c, roughness: 0.8 }),
  select: new THREE.MeshBasicMaterial({ color: 0xffc95e }),
  windowLit: new THREE.MeshBasicMaterial({ color: 0xffc978 }),
  gull: new THREE.MeshStandardMaterial({ color: 0xd9dcd2, roughness: 0.9, side: THREE.DoubleSide }),
  cloud: new THREE.MeshStandardMaterial({
    color: 0xf7ddc2, roughness: 1, transparent: true, opacity: 0.92,
  }),
};

function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
function glowSprite(scale, opacity = 0.8) {
  const tex = canvasTexture((g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,224,160,1)');
    grad.addColorStop(0.4, 'rgba(255,196,110,.45)');
    grad.addColorStop(1, 'rgba(255,196,110,0)');
    g.fillStyle = grad; g.fillRect(0, 0, s, s);
  }, 128);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, opacity, depthWrite: false,
  }));
  sp.scale.set(scale, scale, 1);
  return sp;
}

// Canvas-drawn harbour badges: level numerals and system
// markers that read at play zoom (M5 legibility pass).
function badgeSprite(draw, scale = 0.62) {
  const tex = canvasTexture((g, s) => {
    g.clearRect(0, 0, s, s);
    g.beginPath(); g.arc(s/2, s/2, s*0.44, 0, Math.PI*2);
    g.fillStyle = '#f6ecd4'; g.fill();
    g.lineWidth = s*0.055; g.strokeStyle = '#a83c2a'; g.stroke();
    g.beginPath(); g.arc(s/2, s/2, s*0.36, 0, Math.PI*2);
    g.lineWidth = s*0.02; g.strokeStyle = '#b08d57'; g.stroke();
    draw(g, s);
  }, 128);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  sp.scale.set(scale, scale, 1);
  return sp;
}
const levelBadgeTex = [0,1,2,3].map((n) => badgeSprite((g,s)=>{
  g.fillStyle = '#1f6f6b'; g.font = `900 ${s*0.52}px Georgia, serif`;
  g.textAlign='center'; g.textBaseline='middle';
  g.fillText(String(n), s/2, s/2 + s*0.03);
}, 0.58).material.map);
function systemBadge(kind) {
  return badgeSprite((g,s)=>{
    if (kind==='leak') {
      g.fillStyle='#1f8a94'; g.beginPath();
      g.moveTo(s/2, s*0.24);
      g.bezierCurveTo(s*0.68,s*0.52,s*0.7,s*0.62,s*0.62,s*0.72);
      g.bezierCurveTo(s*0.54,s*0.82,s*0.46,s*0.82,s*0.38,s*0.72);
      g.bezierCurveTo(s*0.3,s*0.62,s*0.32,s*0.52,s/2,s*0.24);
      g.fill();
    } else if (kind==='silt') {
      g.fillStyle='#a87f45'; g.beginPath();
      g.moveTo(s*0.22,s*0.74); g.lineTo(s*0.46,s*0.34);
      g.lineTo(s*0.6,s*0.56); g.lineTo(s*0.7,s*0.44);
      g.lineTo(s*0.82,s*0.74); g.closePath(); g.fill();
    } else { // tide anchor
      g.strokeStyle='#a83c2a'; g.lineWidth=s*0.07; g.lineCap='round';
      g.beginPath(); g.moveTo(s/2,s*0.3); g.lineTo(s/2,s*0.74); g.stroke();
      g.beginPath(); g.moveTo(s*0.34,s*0.44); g.lineTo(s*0.66,s*0.44); g.stroke();
      g.beginPath(); g.arc(s/2,s*0.58,s*0.22,0.15*Math.PI,0.85*Math.PI); g.stroke();
      g.beginPath(); g.arc(s/2,s*0.27,s*0.07,0,Math.PI*2); g.stroke();
    }
  }, 0.78);
}

// ---------------- world building ----------------
const CELL = 2;
const waterY = (level) => -0.58 + level * 0.46;
let world = null; // {group, waters:Map, pips:Map, wheels:Map, barge, ...}
let state = null;
let level = LEVELS[0];
let selected = { x: 1, y: 1 };
let mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'ended'
let camTarget = new THREE.Vector3();
let camPos = new THREE.Vector3(0, 18, 16);

const tileToWorld = (x, y, parsed) => new THREE.Vector3(
  (x - parsed.w / 2 + 0.5) * CELL, 0, (y - parsed.h / 2 + 0.5) * CELL);

function buildBarge() {
  const b = new THREE.Group();
  const hull = mesh(new THREE.BoxGeometry(1.55, 0.42, 0.98), MAT.hull, 0, 0, 0);
  b.add(hull);
  const bow = mesh(new THREE.CylinderGeometry(0.02, 0.52, 0.62, 4), MAT.hull, 1.02, 0, 0);
  bow.rotation.z = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 1.32);
  b.add(bow);
  const stern = mesh(new THREE.BoxGeometry(0.3, 0.5, 0.9), MAT.hullDark, -0.88, 0.05, 0);
  b.add(stern);
  b.add(mesh(new THREE.BoxGeometry(1.62, 0.09, 1.02), MAT.deck, 0.02, 0.25, 0));
  b.add(mesh(new THREE.BoxGeometry(1.66, 0.07, 0.1), MAT.brass, 0.02, 0.18, 0.5));
  b.add(mesh(new THREE.BoxGeometry(1.66, 0.07, 0.1), MAT.brass, 0.02, 0.18, -0.5));
  // cabin with slate roof + chimney
  const cabin = mesh(new THREE.BoxGeometry(0.62, 0.52, 0.72), MAT.cabin, -0.42, 0.56, 0);
  b.add(cabin);
  const roof = mesh(new THREE.CylinderGeometry(0.02, 0.55, 0.78, 4), MAT.roof, -0.42, 0.98, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.25, 1, 1);
  b.add(roof);
  const win = mesh(new THREE.BoxGeometry(0.04, 0.24, 0.4), MAT.windowLit, -0.1, 0.6, 0, false);
  b.add(win);
  const chimney = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.42, 10), MAT.iron, -0.62, 1.05, 0.18);
  b.add(chimney);
  // cargo: crates + barrels + rope coil
  b.add(mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), MAT.deck, 0.42, 0.52, -0.2));
  const crate2 = mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), MAT.deck, 0.4, 0.92, -0.18);
  crate2.rotation.y = 0.4;
  b.add(crate2);
  b.add(mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 12), MAT.timber, 0.45, 0.51, 0.28));
  b.add(mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 12), MAT.timber, 0.08, 0.51, 0.3));
  const coil = mesh(new THREE.TorusGeometry(0.16, 0.055, 8, 20), MAT.rope, 0.78, 0.33, 0.24);
  coil.rotation.x = Math.PI / 2;
  b.add(coil);
  // cream waterline stripe so the hull reads against teal
  b.add(mesh(new THREE.BoxGeometry(1.58, 0.1, 1.0), MAT.cream, 0, 0.14, 0));
  // mast + lantern + rust pennant: the hero silhouette must
  // read from anywhere on the board (M5)
  b.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 8), MAT.timber, 0.72, 1.2, -0.28));
  const lantern = mesh(new THREE.SphereGeometry(0.14, 12, 10), MAT.lampGlow, 0.72, 2.18, -0.28, false);
  b.add(lantern);
  const flag = mesh(new THREE.ConeGeometry(0.2, 0.85, 4), MAT.hull, 1.12, 2.05, -0.28, false);
  flag.rotation.z = -Math.PI / 2; flag.scale.z = 0.18;
  b.add(flag);
  b.userData.flag = flag;
  const glow = glowSprite(1.7, 0.85);
  glow.position.copy(lantern.position);
  b.add(glow);
  b.userData.chimney = chimney;
  return b;
}

function buildWheel() {
  const w = new THREE.Group();
  const rimT = mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 24), MAT.iron);
  w.add(rimT);
  for (let i = 0; i < 3; i++) {
    const spoke = mesh(new THREE.BoxGeometry(0.46, 0.045, 0.045), MAT.hull);
    spoke.rotation.z = (i * Math.PI) / 3;
    w.add(spoke);
  }
  w.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), MAT.brass));
  return w;
}

function buildWorld(lvl) {
  if (world) {
    scene.remove(world.group);
    world.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  seed = 987654 + lvl.n * 7919;
  const parsed = createState(lvl).parsed;
  const group = new THREE.Group();
  const waters = new Map();
  const pips = new Map();
  const wheels = new Map();
  const hitMeshes = [];
  const leakDrips = [];
  const siltMeshes = new Map(); // "x,y" -> mound group, hidden once cleared
  const badges = new Map(); // "x,y" -> level numeral sprite
  const markers = []; // floating leak/silt/tide badges (bobbed)
  const foamFrames = new Map();
  const boardW = parsed.w * CELL;
  const boardH = parsed.h * CELL;

  // quay apron + harbour sea beyond the gate (east) and south
  const quay = mesh(new THREE.BoxGeometry(boardW + 20, 0.5, boardH + 13), MAT.quay, -3, -0.82, -1.2);
  quay.material = MAT.quay;
  group.add(quay);
  const sea = mesh(new THREE.PlaneGeometry(90, 70), MAT.sea, boardW / 2 + 34, -0.66, 6, false);
  sea.rotation.x = -Math.PI / 2;
  sea.receiveShadow = false;
  group.add(sea);
  const seaSouth = mesh(new THREE.PlaneGeometry(120, 40), MAT.sea, 0, -0.7, boardH / 2 + 26, false);
  seaSouth.rotation.x = -Math.PI / 2;
  group.add(seaSouth);

  // chambers
  for (const c of parsed.chambers) {
    const p = tileToWorld(c.x, c.y, parsed);
    const floor = mesh(new THREE.BoxGeometry(CELL, 0.24, CELL), MAT.stoneDark, p.x, -1.02, p.z);
    group.add(floor);
    const water = mesh(
      new THREE.BoxGeometry(CELL - 0.16, 0.1, CELL - 0.16), MAT.water.clone(),
      p.x, waterY(c.level), p.z, false);
    water.receiveShadow = false;
    group.add(water);
    waters.set(c.x + ',' + c.y, water);
    // foam edge riding the water surface: level height reads
    // against the stone at a glance (M5)
    const foam = new THREE.Group();
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xeaf7ee, transparent: true, opacity: 0.85, depthWrite: false });
    for (const [fx, fz, w, d] of [
      [0,-0.86,CELL-0.14,0.09],[0,0.86,CELL-0.14,0.09],
      [-0.86,0,0.09,CELL-0.14],[0.86,0,0.09,CELL-0.14]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w,0.035,d), foamMat);
      bar.position.set(fx,0,fz); foam.add(bar);
    }
    foam.position.set(p.x, waterY(c.level)+0.07, p.z);
    group.add(foam);
    foamFrames.set(c.x + ',' + c.y, foam);
    // level numeral badge over the gauge post
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({
      map: levelBadgeTex[c.level], transparent: true, depthWrite: false }));
    badge.scale.set(0.58,0.58,1);
    badge.position.set(p.x + 0.82, 1.62, p.z - 0.82);
    group.add(badge);
    badges.set(c.x + ',' + c.y, badge);
    // gauge post with level pips (NE corner)
    const post = mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.5, 8), MAT.timber,
      p.x + 0.82, 0.25, p.z - 0.82);
    group.add(post);
    const pipMeshes = [];
    for (let i = 0; i < 3; i++) {
      const pip = mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3),
        i < c.level ? MAT.pipOn : MAT.pipOff,
        p.x + 0.82, -0.12 + i * 0.46, p.z - 0.82, false);
      group.add(pip);
      pipMeshes.push(pip);
    }
    pips.set(c.x + ',' + c.y, pipMeshes);
    // sluice wheel on a stub post (SW corner)
    const stub = mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 8), MAT.iron,
      p.x - 0.82, 0.35, p.z + 0.82);
    group.add(stub);
    const wheel = buildWheel();
    wheel.position.set(p.x - 0.82, 0.98, p.z + 0.82);
    wheel.rotation.y = Math.PI / 5;
    group.add(wheel);
    wheels.set(c.x + ',' + c.y, { wheel, spin: 0 });
    // invisible hit box for picking
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(CELL, 2.4, CELL),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(p.x, 0.2, p.z);
    hit.userData = { x: c.x, y: c.y };
    group.add(hit);
    hitMeshes.push(hit);
    // depth-system tells (sealed until VII-IX, drawn loud from
    // M2 so the unsealing reads as recognition, not surprise):
    // a cracked wall weeping a drip stream into a rippling
    // puddle, and silt mounds big enough to foul a sluice.
    if (isLeakCell(lvl, c.x, c.y)) {
      const crack = mesh(new THREE.BoxGeometry(0.11, 1.5, 0.11), MAT.iron,
        p.x - 0.92, 0.12, p.z - 0.3, false);
      crack.rotation.z = 0.18;
      group.add(crack);
      const crack2 = mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), MAT.iron,
        p.x - 0.78, -0.28, p.z - 0.3, false);
      crack2.rotation.z = -0.42;
      group.add(crack2);
      const stain = mesh(new THREE.BoxGeometry(0.3, 1.35, 0.04),
        new THREE.MeshStandardMaterial({
          color: 0x2e4a4a, roughness: 0.35, transparent: true, opacity: 0.55,
        }), p.x - 0.95, -0.1, p.z - 0.3, false);
      group.add(stain);
      const puddle = mesh(new THREE.CircleGeometry(0.58, 20), MAT.sea,
        p.x - 0.6, -0.88, p.z - 0.3, false);
      puddle.rotation.x = -Math.PI / 2;
      group.add(puddle);
      const ripple = mesh(new THREE.RingGeometry(0.2, 0.27, 24),
        new THREE.MeshBasicMaterial({
          color: 0xbfeee8, transparent: true, opacity: 0.75,
          side: THREE.DoubleSide,
        }), p.x - 0.6, -0.86, p.z - 0.3, false);
      ripple.rotation.x = -Math.PI / 2;
      group.add(ripple);
      const leakBadge = systemBadge('leak');
      leakBadge.position.set(p.x - 0.55, 1.85, p.z - 0.3);
      leakBadge.visible = !!lvl.rules.leak;
      group.add(leakBadge);
      markers.push({ sp: leakBadge, baseY: 1.85, phase: 0 });
      const leakRing = mesh(new THREE.TorusGeometry(0.8, 0.05, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0x57c4bb }), p.x, 0.95, p.z, false);
      leakRing.rotation.x = Math.PI/2;
      leakRing.visible = !!lvl.rules.leak;
      group.add(leakRing);
      markers.push({ sp: leakRing, baseY: 0.95, phase: 2, ring: true });
      for (let i = 0; i < 3; i++) {
        const drip = mesh(new THREE.SphereGeometry(0.075, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0x9fe8e0 }),
          p.x - 0.82, 0.5 - i * 0.45, p.z - 0.3, false);
        drip.scale.y = 1.9;
        group.add(drip);
        leakDrips.push({ drip, phase: i / 3, top: 0.62, bottom: -0.84 });
      }
    }
    if ((lvl.siltCells || []).some(([sx, sy]) => sx === c.x && sy === c.y)) {
      const siltGroup = new THREE.Group();
      const wet = mesh(new THREE.CircleGeometry(0.78, 20),
        new THREE.MeshStandardMaterial({ color: 0x4a3d2a, roughness: 0.45 }),
        p.x + 0.3, -0.89, p.z + 0.42, false);
      wet.rotation.x = -Math.PI / 2;
      siltGroup.add(wet);
      const mound = mesh(new THREE.ConeGeometry(0.8, 0.95, 14), MAT.silt,
        p.x + 0.42, -0.5, p.z + 0.42);
      siltGroup.add(mound);
      const mound2 = mesh(new THREE.ConeGeometry(0.46, 0.48, 12), MAT.silt,
        p.x + 0.02, -0.74, p.z + 0.66);
      siltGroup.add(mound2);
      const mound3 = mesh(new THREE.ConeGeometry(0.3, 0.3, 10), MAT.silt,
        p.x + 0.68, -0.82, p.z + 0.08);
      siltGroup.add(mound3);
      const siltBadge = systemBadge('silt');
      siltBadge.position.set(p.x + 0.35, 1.55, p.z + 0.4);
      siltBadge.visible = !!lvl.rules.silt;
      siltGroup.add(siltBadge);
      markers.push({ sp: siltBadge, baseY: 1.55, phase: 1.3 });
      const siltRing = mesh(new THREE.TorusGeometry(0.72, 0.05, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xc2a06b }), p.x + 0.3, 0.55, p.z + 0.42, false);
      siltRing.rotation.x = Math.PI/2;
      siltRing.visible = !!lvl.rules.silt;
      siltGroup.add(siltRing);
      group.add(siltGroup);
      siltMeshes.set(c.x + ',' + c.y, siltGroup);
    }
  }

  // walls: solid quay blocks on '#' cells; sills + gate posts
  // on internal chamber edges.
  for (let y = 0; y < parsed.h; y++) {
    for (let x = 0; x < parsed.w; x++) {
      if (!parsed.walls.has(x + ',' + y)) continue;
      const p = tileToWorld(x, y, parsed);
      const block = mesh(new THREE.BoxGeometry(CELL, 1.95, CELL), MAT.stone, p.x, -0.05, p.z);
      group.add(block);
      const cap = mesh(new THREE.BoxGeometry(CELL + 0.12, 0.16, CELL + 0.12), MAT.capStone, p.x, 0.98, p.z);
      group.add(cap);
      // dressing on some quay blocks away from the action
      const r = rnd();
      const edge = x === 0 || y === 0 || x === parsed.w - 1 || y === parsed.h - 1;
      if (edge && r < 0.3) {
        group.add(mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), MAT.deck, p.x + 0.3, 1.37, p.z - 0.25));
      } else if (edge && r < 0.5) {
        group.add(mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.66, 12), MAT.timber, p.x - 0.35, 1.39, p.z + 0.3));
      } else if (r < 0.16) {
        const bollard = mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.5, 10), MAT.iron, p.x, 1.3, p.z);
        group.add(bollard);
        group.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), MAT.iron, p.x, 1.58, p.z));
      }
    }
  }
  for (const c of parsed.chambers) {
    const p = tileToWorld(c.x, c.y, parsed);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (!parsed.index.has(nx + ',' + ny)) continue;
      const mx = p.x + dx * CELL / 2;
      const mz = p.z + dy * CELL / 2;
      const sill = mesh(
        new THREE.BoxGeometry(dx ? 0.22 : CELL, 0.85, dy ? 0.22 : CELL),
        MAT.stone, mx, -0.62, mz);
      group.add(sill);
      for (const s of [-1, 1]) {
        const post = mesh(new THREE.BoxGeometry(0.24, 1.7, 0.24), MAT.timber,
          mx + (dy ? s * (CELL / 2 - 0.12) : 0), 0.05,
          mz + (dx ? s * (CELL / 2 - 0.12) : 0));
        group.add(post);
        group.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), MAT.brass,
          post.position.x, 0.98, post.position.z));
      }
    }
  }

  // sea gate: stone arch + open doors + tide gauge board (tell)
  const ep = tileToWorld(parsed.exit.x, parsed.exit.y, parsed);
  for (const s of [-1, 1]) {
    group.add(mesh(new THREE.BoxGeometry(0.55, 3.1, 0.55), MAT.stone,
      ep.x + 0.95, 0.6, ep.z + s * 1.05));
    group.add(mesh(new THREE.ConeGeometry(0.48, 0.7, 4), MAT.roof,
      ep.x + 0.95, 2.5, ep.z + s * 1.05));
    const door = mesh(new THREE.BoxGeometry(0.12, 1.9, 0.95), MAT.timber,
      ep.x + 1.25, 0.05, ep.z + s * 1.45);
    door.rotation.y = s * 0.85;
    group.add(door);
  }
  group.add(mesh(new THREE.BoxGeometry(0.6, 0.55, 2.75), MAT.stone, ep.x + 0.95, 2.32, ep.z));
  const gateLamp = mesh(new THREE.SphereGeometry(0.14, 12, 10), MAT.lampGlow, ep.x + 0.95, 1.95, ep.z, false);
  group.add(gateLamp);
  const gateGlow = glowSprite(1.7, 0.8);
  gateGlow.position.copy(gateLamp.position);
  group.add(gateGlow);
  // marked tide gauge: cream board, four level bands in the
  // water colours, rust ticks and a brass float riding the
  // gate chamber's own level (M2: marked, still sealed).
  const gauge = mesh(new THREE.BoxGeometry(0.12, 2.3, 0.56), MAT.cream, ep.x + 0.62, 0.42, ep.z - 1.05);
  group.add(gauge);
  const bandCols = [0x8fd0c2, 0x57b8ae, 0x2b918a, 0x125e63];
  for (let i = 0; i < 4; i++) {
    group.add(mesh(new THREE.BoxGeometry(0.07, 0.34, 0.4),
      new THREE.MeshStandardMaterial({ color: bandCols[i], roughness: 0.5 }),
      ep.x + 0.54, -0.42 + i * 0.46, ep.z - 1.05, false));
    group.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 0.52), MAT.hull,
      ep.x + 0.53, -0.62 + i * 0.46, ep.z - 1.05, false));
  }
  const gateFloat = mesh(new THREE.SphereGeometry(0.14, 12, 10), MAT.brass,
    ep.x + 0.4, waterY(lvl.exitLevel), ep.z - 1.05, false);
  group.add(gateFloat);
  // rust pennant over the arch: the way out reads from anywhere
  const flagPole = mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8), MAT.timber,
    ep.x + 0.95, 3.25, ep.z);
  group.add(flagPole);
  const pennant = mesh(new THREE.ConeGeometry(0.3, 1.15, 4), MAT.hull,
    ep.x + 1.55, 3.78, ep.z, false);
  pennant.rotation.z = -Math.PI / 2;
  pennant.scale.z = 0.16;
  group.add(pennant);
  // sea-gate chamber marker (M3 fix for the Dock V live
  // NO-GO: the exit direction was illegible in the gate
  // pocket). A pulsing cream ring floats over the gate
  // chamber itself, rust chevrons stream east through the
  // arch, and a pale channel strip paints the way out on
  // the water — the goal chamber reads from anywhere.
  const gateRing = mesh(new THREE.TorusGeometry(0.78, 0.05, 10, 36),
    new THREE.MeshBasicMaterial({ color: 0xf6ecd4 }), ep.x, 1.72, ep.z, false);
  gateRing.rotation.x = Math.PI / 2;
  group.add(gateRing);
  const gateRingInner = mesh(new THREE.TorusGeometry(0.56, 0.035, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xc4502f }), ep.x, 1.72, ep.z, false);
  const tideBadge = systemBadge('tide');
  tideBadge.position.set(ep.x, 2.55, ep.z);
  tideBadge.visible = !!lvl.rules.tide;
  group.add(tideBadge);
  markers.push({ sp: tideBadge, baseY: 2.55, phase: 0.7 });
  gateRingInner.rotation.x = Math.PI / 2;
  group.add(gateRingInner);
  const channel = mesh(new THREE.BoxGeometry(3.4, 0.04, 1.05),
    new THREE.MeshBasicMaterial({
      color: 0xf6ecd4, transparent: true, opacity: 0.34, depthWrite: false,
    }), ep.x + 1.15, waterY(lvl.exitLevel) + 0.09, ep.z, false);
  group.add(channel);
  const gateChevrons = [];
  for (let i = 0; i < 3; i++) {
    const ch = mesh(new THREE.ConeGeometry(0.3, 0.65, 4),
      new THREE.MeshBasicMaterial({ color: 0xc4502f }),
      ep.x + 0.1 + i * 0.85, 1.72, ep.z, false);
    ch.rotation.z = -Math.PI / 2;
    ch.scale.z = 0.5;
    gateChevrons.push(ch);
    group.add(ch);
  }

  // selection frame + chevron
  const selFrame = new THREE.Group();
  for (const [fx, fz, w, d] of [
    [0, -1, CELL + 0.1, 0.12], [0, 1, CELL + 0.1, 0.12],
    [-1, 0, 0.12, CELL + 0.1], [1, 0, 0.12, CELL + 0.1],
  ]) {
    selFrame.add(mesh(new THREE.BoxGeometry(w, 0.1, d), MAT.select, fx, 0, fz, false));
  }
  const chevron = mesh(new THREE.ConeGeometry(0.3, 0.55, 4), MAT.select, 0, 1.15, 0, false);
  chevron.rotation.x = Math.PI;
  selFrame.add(chevron);
  selFrame.position.y = 1.06;
  group.add(selFrame);

  // neighbour preview frames: cream = equal water, she can
  // cross; rust = the gate would hold (preview before commit)
  const neighbourFrames = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf6ecd4 });
    for (const [fx, fz, w, d] of [
      [0,-0.92,CELL-0.1,0.1],[0,0.92,CELL-0.1,0.1],
      [-0.92,0,0.1,CELL-0.1],[0.92,0,0.1,CELL-0.1]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w,0.07,d), mat);
      bar.position.set(fx,0,fz); f.add(bar);
    }
    f.userData.mat = mat;
    f.visible = false;
    group.add(f);
    neighbourFrames.push(f);
  }

  const barge = buildBarge();
  barge.scale.setScalar(1.24);
  group.add(barge);

  // ---- harbour backdrop: warehouses, cranes, lamps, lighthouse
  const backdrop = new THREE.Group();
  const warehouseCols = [0xb08a68, 0xa4715c, 0x8d9a94, 0xc0a075, 0x9a7d6b];
  let warehouseIdx = 0;
  const warehouse = (x, z, w, h, d, rotY) => {
    const g = new THREE.Group();
    const wallCol = warehouseCols[warehouseIdx++ % warehouseCols.length];
    g.add(mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.95 }), 0, h / 2 - 1, 0));
    // cream cornice + stone plinth + big harbour doors
    g.add(mesh(new THREE.BoxGeometry(w + 0.3, 0.32, d + 0.3), MAT.cream, 0, h - 1.05, 0));
    g.add(mesh(new THREE.BoxGeometry(w + 0.25, 0.7, d + 0.25), MAT.stone, 0, -0.75, 0));
    for (let i = 0; i < Math.max(1, Math.floor(w / 3.4)); i++) {
      const dx = -w/2 + 1.9 + i * 3.4;
      g.add(mesh(new THREE.BoxGeometry(1.7, 2.3, 0.1), MAT.timber, dx, 0.15, d/2 + 0.04));
      g.add(mesh(new THREE.BoxGeometry(1.9, 0.22, 0.14), MAT.cream, dx, 1.4, d/2 + 0.05));
    }
    g.add(mesh(new THREE.BoxGeometry(0.55, 1.5, 0.55), MAT.stone, w/2 - 1.1, h + 0.35, 0));
    for (const s of [-1, 1]) {
      const slab = mesh(new THREE.BoxGeometry(w + 0.7, 0.22, d * 0.68), MAT.roof,
        0, h - 0.55 + d * 0.14, s * d * 0.24);
      slab.rotation.x = -s * 0.62;
      g.add(slab);
    }
    for (let i = 0; i < Math.floor(w / 1.6); i++) {
      for (let j = 0; j < Math.floor(h / 1.7); j++) {
        if (rnd() < 0.45) continue;
        g.add(mesh(new THREE.BoxGeometry(0.55, 0.75, 0.06), MAT.windowLit,
          -w / 2 + 1 + i * 1.6, 2.1 + j * 1.55, d / 2 + 0.03, false));
      }
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  };
  backdrop.add(warehouse(-boardW / 2 - 8, -boardH / 2 - 8, 10, 5.5, 5.5, 0.12));
  backdrop.add(warehouse(-2, -boardH / 2 - 11, 13, 6.5, 6.5, -0.05));
  backdrop.add(warehouse(boardW / 2 + 3, -boardH / 2 - 10, 9, 5, 5.5, -0.18));
  backdrop.add(warehouse(-boardW / 2 - 10, 2, 9, 5.5, 6, Math.PI / 2.4));
  const crane = (x, z, rotY) => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(0.5, 9, 0.5), MAT.timber, 0, 3.5, 0));
    const jib = mesh(new THREE.BoxGeometry(8.5, 0.4, 0.4), MAT.timber, 3.2, 7.9, 0);
    jib.rotation.z = 0.16;
    g.add(jib);
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.6, 6), MAT.iron, 6.6, 5.9, 0));
    g.add(mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), MAT.deck, 6.6, 3.2, 0));
    g.add(mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), MAT.stoneDark, 0, -0.6, 0));
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  };
  backdrop.add(crane(-boardW / 2 - 4.5, -boardH / 2 - 2, 0.7));
  backdrop.add(crane(boardW / 2 + 9, boardH / 2 + 6, -2.2));
  // lighthouse beyond the sea gate
  const lh = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    lh.add(mesh(new THREE.CylinderGeometry(1.05 - i * 0.13, 1.18 - i * 0.13, 1.9, 14),
      i % 2 ? MAT.hull : MAT.cream, 0, i * 1.9, 0));
  }
  lh.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.8, 12), MAT.iron, 0, 8.0, 0));
  lh.add(mesh(new THREE.SphereGeometry(0.42, 12, 10), MAT.lampGlow, 0, 8.0, 0, false));
  lh.add(mesh(new THREE.ConeGeometry(0.85, 0.9, 12), MAT.roof, 0, 8.85, 0));
  const lhGlow = glowSprite(4.2, 0.85);
  lhGlow.position.set(0, 8.0, 0);
  lh.add(lhGlow);
  lh.position.set(boardW / 2 + 23, -0.4, -boardH / 2 - 6);
  lh.scale.setScalar(0.85);
  backdrop.add(lh);
  // lamp posts along the quay
  const lamps = [];
  for (const [lx, lz] of [
    [-boardW / 2 - 2.5, boardH / 2 + 2.5], [0, boardH / 2 + 3],
    [boardW / 2 + 3, boardH / 2 + 2], [-boardW / 2 - 3, -2],
  ]) {
    const post = mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 8), MAT.iron, lx, 0.7, lz);
    backdrop.add(post);
    backdrop.add(mesh(new THREE.SphereGeometry(0.2, 12, 10), MAT.lampGlow, lx, 2.55, lz, false));
    const glow = glowSprite(2.0, 0.7);
    glow.position.set(lx, 2.55, lz);
    backdrop.add(glow);
    lamps.push(glow);
  }
  // dawn clouds
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let j = 0; j < n; j++) {
      const puff = mesh(new THREE.SphereGeometry(1.6 + rnd() * 1.8, 12, 10), MAT.cloud,
        j * 2.1 - n, rnd() * 0.7, rnd() * 1.2, false);
      puff.scale.y = 0.42;
      puff.castShadow = false;
      cloud.add(puff);
    }
    cloud.position.set(-38 + rnd() * 76, 15 + rnd() * 9, -34 - rnd() * 22);
    clouds.push(cloud);
    backdrop.add(cloud);
  }
  // gradient dawn sky dome + far headland silhouette
  const skyTex = canvasTexture((g, sz) => {
    const grad = g.createLinearGradient(0, 0, 0, sz);
    grad.addColorStop(0, '#7fb3b8');
    grad.addColorStop(0.42, '#e8c9a0');
    grad.addColorStop(0.62, '#f7cf9e');
    grad.addColorStop(1, '#f2bd8a');
    g.fillStyle = grad; g.fillRect(0, 0, sz, sz);
  }, 256);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 14),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  sky.position.y = 6;
  backdrop.add(sky);
  for (const [hx, hz, hw, hh] of [[-46,-52,44,9],[18,-58,52,12],[62,-40,36,8]]) {
    const hill = mesh(new THREE.ConeGeometry(hw/2, hh, 7),
      new THREE.MeshStandardMaterial({ color: 0x6d857f, roughness: 1, flatShading: true }),
      hx, hh/2 - 2.5, hz, false);
    hill.scale.z = 0.42;
    backdrop.add(hill);
  }
  const sunSprite = glowSprite(30, 0.95);
  sunSprite.position.set(52, 13, -46);
  backdrop.add(sunSprite);
  // foreground quay dressing: plank walkway + cargo waiting
  const walk = mesh(new THREE.BoxGeometry(boardW + 8, 0.14, 2.2), MAT.deck,
    0, -0.5, boardH / 2 + 3.4);
  group.add(walk);
  for (let i = 0; i < 7; i++) {
    const fx = -boardW/2 + 1 + i * (boardW / 6) + (rnd() - 0.5);
    if (i % 2 === 0) {
      group.add(mesh(new THREE.BoxGeometry(0.85,0.85,0.85), MAT.deck, fx, -0.12, boardH/2 + 4.9));
      const top = mesh(new THREE.BoxGeometry(0.62,0.62,0.62), MAT.deck, fx + 0.12, 0.62, boardH/2 + 4.85);
      top.rotation.y = 0.4; group.add(top);
    } else {
      group.add(mesh(new THREE.CylinderGeometry(0.36,0.32,0.85,12), MAT.timber, fx, -0.14, boardH/2 + 4.9));
      const coil = mesh(new THREE.TorusGeometry(0.42,0.13,8,20), MAT.rope, fx + 0.85, -0.48, boardH/2 + 3.2);
      coil.rotation.x = Math.PI/2; group.add(coil);
    }
  }
  group.add(backdrop);

  // gulls
  const gulls = [];
  for (let i = 0; i < 7; i++) {
    const gull = new THREE.Group();
    const wingGeo = new THREE.ConeGeometry(0.13, 0.8, 4);
    const wl = mesh(wingGeo, MAT.gull, -0.5, 0, 0, false);
    wl.rotation.z = Math.PI / 2.25;
    wl.scale.z = 0.25;
    const wr = mesh(wingGeo, MAT.gull, 0.5, 0, 0, false);
    wr.rotation.z = -Math.PI / 2.25;
    wr.scale.z = 0.25;
    gull.add(wl); gull.add(wr);
    gull.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), MAT.gull, 0, 0, 0, false));
    gulls.push({
      gull, wl, wr,
      radius: 16 + rnd() * 14, height: 12 + rnd() * 5,
      speed: 0.1 + rnd() * 0.12, phase: rnd() * Math.PI * 2,
    });
    group.add(gull);
  }

  scene.add(group);
  world = {
    group, waters, pips, wheels, hitMeshes, barge, selFrame, chevron,
    gulls, clouds, sea, seaSouth, parsed, leakDrips, siltMeshes, gateFloat, pennant,
    gateRing, gateRingInner, gateChevrons, gateChannel: channel, gateEp: ep,
    badges, markers, foamFrames, neighbourFrames,
    bargePos: new THREE.Vector3(), bargeYaw: 0, targetYaw: 0,
  };
  syncActors(true);
  frameCamera();
  return world;
}

function frameCamera() {
  const { parsed } = world;
  const span = Math.max(parsed.w, parsed.h * 1.25);
  const dist = span * 1.5 + 4.5;
  if (mode === 'menu') {
    camPos.set(-3.5, dist * 0.78, dist * 0.98);
    camTarget.set(-4.2, 0, 0.5);
  } else {
    camPos.set(1.2, dist * 0.94, dist * 0.84);
    camTarget.set(0.6, 0, 0.2);
  }
}

function syncActors(snap = false) {
  if (!world || !state) return;
  const p = tileToWorld(state.x, state.y, world.parsed);
  const lvl = levelAt(state, state.x, state.y);
  const target = new THREE.Vector3(p.x, waterY(lvl) + 0.4, p.z);
  if (snap) {
    world.bargePos.copy(target);
    world.barge.position.copy(target);
  }
  world.bargeTarget = target;
  const sp = tileToWorld(selected.x, selected.y, world.parsed);
  world.selFrame.position.set(sp.x, 1.06, sp.z);
  for (const c of world.parsed.chambers) {
    const key = c.x + ',' + c.y;
    const lvlNow = levelAt(state, c.x, c.y);
    world.waters.get(key).userData.targetY = waterY(lvlNow);
    if (snap) world.waters.get(key).position.y = waterY(lvlNow);
    world.pips.get(key).forEach((pip, i) => {
      pip.material = i < lvlNow ? MAT.pipOn : MAT.pipOff;
    });
    // four unmistakable water colours, one per level (M5)
    const stepCols = [0xa8dcc8, 0x5db8ac, 0x1f8a8a, 0x0d4f63];
    world.waters.get(key).material.color.setHex(stepCols[lvlNow]);
    if (world.badges) world.badges.get(key).material.map = levelBadgeTex[lvlNow];
    if (world.foamFrames) {
      world.foamFrames.get(key).position.y = waterY(lvlNow) + 0.07;
    }
  }
  // neighbour preview: cream frame = equal, crossable now;
  // rust frame = unequal, the gate would hold
  if (world.neighbourFrames) {
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    const bargeLvlNow = levelAt(state, state.x, state.y);
    world.neighbourFrames.forEach((f, i) => {
      const nx = state.x + dirs[i][0];
      const ny = state.y + dirs[i][1];
      if (!world.parsed.index.has(nx + ',' + ny)) { f.visible = false; return; }
      const np = tileToWorld(nx, ny, world.parsed);
      f.position.set(np.x, waterY(levelAt(state, nx, ny)) + 0.22, np.z);
      f.userData.mat.color.setHex(
        levelAt(state, nx, ny) === bargeLvlNow ? 0xf6ecd4 : 0xc4502f);
      f.visible = mode === 'playing';
    });
  }
  // cleared silt mounds vanish from the chamber (M4: the
  // clearing turn must read in the world, not just the ledger)
  if (world.siltMeshes) {
    for (const [key, grp] of world.siltMeshes) {
      const [sx, sy] = key.split(',').map(Number);
      grp.visible = isSilted(state, sx, sy);
    }
  }
}

// ---------------- particles ----------------
const P_MAX = 900;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(P_MAX * 3);
const pCol = new Float32Array(P_MAX * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.14, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false,
}));
points.frustumCulled = false;
scene.add(points);
const particles = [];
function spawnParticles(pos, color, count, speed = 1.7, life = 0.85, up = 2.6) {
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    if (particles.length >= P_MAX) break;
    particles.push({
      x: pos.x, y: pos.y, z: pos.z,
      vx: (Math.random() - 0.5) * speed * 2,
      vy: Math.random() * up + 0.6,
      vz: (Math.random() - 0.5) * speed * 2,
      life: life * (0.6 + Math.random() * 0.7), age: 0,
      r: c.r, g: c.g, b: c.b, grav: 5.2,
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  for (let i = 0; i < P_MAX; i++) {
    const p = particles[i];
    if (p) {
      pPos.set([p.x, p.y, p.z], i * 3);
      const fade = 1 - p.age / p.life;
      pCol.set([p.r * fade + 0.25, p.g * fade + 0.22, p.b * fade + 0.2], i * 3);
    } else {
      pPos.set([0, -50, 0], i * 3);
    }
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

// ---------------- HUD / flow ----------------
function pips(el, total, on, cls = '') {
  el.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const s = document.createElement('span');
    s.className = 'pip ' + cls + (i < on ? ' on' : '');
    el.appendChild(s);
  }
}
function showBanner(text, ms = 1700) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => b.classList.add('hidden'), ms);
}
function floater(text, worldPos) {
  const v = worldPos.clone().project(camera);
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px';
  el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1550);
}
function ruleChips() {
  const chips = $('rule-chips');
  chips.innerHTML = '';
  // Live chips carry the forecast a keeper needs (no oracle:
  // the schedule is public, the line is still yours to find).
  const defs = [
    ['tide', 'VII', () =>
      `⚓ tide → level ${tideNext(state)} in ${tideIn(state)}`],
    ['leak', 'VIII', () => `💧 leak drains in ${leakIn(state)}`],
    ['silt', 'IX', () => {
      const left = state.silt.size;
      return left ? `⛰ silt · ${left} mound${left > 1 ? 's' : ''}` : '⛰ silt cleared';
    }],
  ];
  for (const [key, at, label] of defs) {
    const span = document.createElement('span');
    if (level.rules[key]) {
      span.className = 'chip live';
      span.textContent = label();
      span.title = key === 'tide'
        ? 'The tide forces the sea-gate chamber to the gauge mark on schedule.'
        : key === 'leak'
          ? 'The cracked chamber drains one level on schedule.'
          : 'Raising a silted chamber spends a turn clearing the mound first.';
    } else {
      span.className = 'chip sealed';
      span.textContent = `? · ${at}`;
      span.title = 'Sealed in the ledger — a later dock unseals it.';
    }
    chips.appendChild(span);
  }
}
function refreshHUD(readout, denied = false) {
  $('dock-name').textContent = level.name;
  $('dock-sub').textContent = `${level.place} · Dock ${ROMAN[level.n - 1]}`;
  $('turn-count').textContent = `${state.turn} / ${level.limit}`;
  $('turn-sub').textContent = `turns · par ${level.par}`;
  $('tide-fill').style.width =
    Math.max(0, 100 - (state.turn / level.limit) * 100) + '%';
  const selLvl = levelAt(state, selected.x, selected.y);
  const bargeLvl = levelAt(state, state.x, state.y);
  const gateLvl = levelAt(state, state.parsed.exit.x, state.parsed.exit.y);
  pips($('level-pips'), 3, selLvl);
  $('level-count').textContent = `level ${selLvl}` +
    (selected.x === state.x && selected.y === state.y ? ' · barge here' : '');
  pips($('barge-pips'), 3, bargeLvl, 'barge');
  $('gate-label').textContent = `⚓ sea gate · level ${gateLvl}`;
  $('hint').textContent = level.hint;
  ruleChips();
  if (readout !== undefined) {
    const r = $('readout');
    r.textContent = readout;
    r.classList.toggle('denied', denied);
  }
}
function buildCards() {
  const wrap = $('dock-cards');
  wrap.innerHTML = '';
  for (let n = 1; n <= 12; n++) {
    const btn = document.createElement('button');
    btn.className = 'dock-card';
    const lvl = LEVELS[n - 1];
    if (lvl && n <= save.unlocked) {
      const rank = save.ranks[n];
      btn.innerHTML =
        `<span class="roman">${ROMAN[n - 1]}</span>` +
        (rank ? `<span class="seal">${rank}</span>` : '') +
        `<span class="card-name">${lvl.name}</span>` +
        `<span class="card-meta">par ${lvl.par} · tide window ${lvl.limit}</span>`;
      btn.addEventListener('click', () => { audio(); startDock(n); });
    } else {
      btn.disabled = true;
      btn.innerHTML =
        `<span class="roman">${ROMAN[n - 1]}</span>` +
        `<span class="card-name">${lvl ? 'Locked in the ledger' : 'Sealed in the ledger'}</span>` +
        `<span class="card-meta">${lvl ? 'clear the dock before' : 'a later tide brings it'}</span>`;
    }
    wrap.appendChild(btn);
  }
}
function show(id) {
  for (const o of ['menu', 'how', 'settings', 'pause', 'end']) {
    $(o).classList.toggle('hidden', o !== id);
  }
  if (!id) for (const o of ['menu', 'how', 'settings', 'pause', 'end']) {
    $(o).classList.add('hidden');
  }
}
function startDock(n) {
  level = LEVELS[n - 1];
  state = createState(level);
  selected = { x: state.x, y: state.y };
  mode = 'playing';
  buildWorld(level);
  show(null);
  $('hud').classList.remove('hidden');
  refreshHUD('The barge is waiting on your word, harbourmaster.');
  showBanner(`Dock ${ROMAN[level.n - 1]} — ${level.name}`, 1500);
}
function toMenu() {
  mode = 'menu';
  level = LEVELS[0];
  state = createState(level);
  selected = { x: state.x, y: state.y };
  buildWorld(level);
  buildCards();
  $('hud').classList.add('hidden');
  show('menu');
}
function endDock() {
  mode = 'ended';
  const won = state.status === 'won';
  if (won) {
    const rank = rankFor(level, state.turn);
    const order = { S: 3, A: 2, B: 1 };
    if (!save.ranks[level.n] || order[rank] > order[save.ranks[level.n]]) {
      save.ranks[level.n] = rank;
    }
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, level.n + 1));
    persist();
    $('rank-seal').textContent = rank;
    $('rank-seal').style.display = '';
    $('end-title').textContent = 'Out through the sea gate';
    $('end-text').textContent =
      `The barge rides the dawn tide in ${state.turn} turns ` +
      `(par ${level.par}) — rank ${rank}. The ledger is signed.`;
    $('next-btn').querySelector('span').textContent =
      level.n < LEVELS.length ? 'Next dock' : 'Back to the ledger';
    sfx.win();
    const ep = tileToWorld(state.x, state.y, world.parsed);
    spawnParticles(new THREE.Vector3(ep.x, 1.6, ep.z), 0xffc95e, 90, 2.4, 1.3, 3.4);
    spawnParticles(new THREE.Vector3(ep.x, 1.2, ep.z), 0x57c4bb, 60, 2.0, 1.1, 2.8);
  } else {
    $('rank-seal').style.display = 'none';
    $('end-title').textContent = 'The tide window closes';
    $('end-text').textContent =
      `The window shuts with the barge still inside Dock ${ROMAN[level.n - 1]}. ` +
      'Level a corridor once and row it — chasing each gate eats the tide.';
    $('next-btn').querySelector('span').textContent = 'Work it anew';
    sfx.lose();
    addTrauma(0.35);
  }
  setTimeout(() => { if (mode === 'ended') show('end'); }, 950);
}

function doAction(action) {
  if (mode !== 'playing' || !state || state.status !== 'playing') return null;
  const before = { x: state.x, y: state.y };
  const { state: next, events, denied } = applyAction(state, action);
  if (denied) {
    refreshHUD(denied, true);
    sfx.denied();
    addTrauma(0.16);
    return { denied };
  }
  state = next;
  let readout = '';
  for (const ev of events) {
    if (ev.type === 'raise' || ev.type === 'lower') {
      const p = tileToWorld(ev.x, ev.y, world.parsed);
      spawnParticles(new THREE.Vector3(p.x, waterY(ev.level) + 0.25, p.z),
        0x9fe8e0, 34, 1.5, 0.8, 2.7);
      const w = world.wheels.get(ev.x + ',' + ev.y);
      if (w) w.spin += ev.type === 'raise' ? 7 : -7;
      floater(`level ${ev.level}`, new THREE.Vector3(p.x, 1.7, p.z));
      readout = ev.type === 'raise'
        ? `The sluice wheel turns — that chamber rises to level ${ev.level}.`
        : `Water sighs out — that chamber falls to level ${ev.level}.`;
      if (ev.type === 'raise') sfx.raise(); else sfx.lower();
    } else if (ev.type === 'silt') {
      readout = 'The wheel grinds through silt — the mound is cleared, but the water has not risen. Raise again to lift her.';
      const p = tileToWorld(ev.x, ev.y, world.parsed);
      spawnParticles(new THREE.Vector3(p.x, 0.4, p.z), 0xb09a6d, 40, 1.6, 0.9, 2.2);
      floater('silt cleared', new THREE.Vector3(p.x, 1.7, p.z));
      splash(0.3, 0.12, 420);
    } else if (ev.type === 'move') {
      selected = { x: state.x, y: state.y };
      world.targetYaw = Math.atan2(-(ev.y - before.y), ev.x - before.x);
      const p = tileToWorld(ev.x, ev.y, world.parsed);
      spawnParticles(new THREE.Vector3(p.x, waterY(levelAt(state, ev.x, ev.y)) + 0.2, p.z),
        0xbfeee8, 26, 1.2, 0.7, 1.9);
      readout = 'Equal water — the gate swings and the barge glides through.';
      sfx.move();
    } else if (ev.type === 'tide') {
      readout += ` The tide takes the sea gate to level ${ev.level}, sluices or no.`;
      const p = tileToWorld(ev.x, ev.y, world.parsed);
      spawnParticles(new THREE.Vector3(p.x, waterY(ev.level) + 0.3, p.z),
        0x9fe8e0, 46, 1.9, 1.0, 3.0);
      floater(`tide → level ${ev.level}`, new THREE.Vector3(p.x, 2.0, p.z));
      splash(0.4, 0.14, 520);
    } else if (ev.type === 'leak') {
      readout += ` The cracked chamber leaks down to level ${ev.level}.`;
      const p = tileToWorld(ev.x, ev.y, world.parsed);
      floater(`leak → level ${ev.level}`, new THREE.Vector3(p.x, 1.7, p.z));
      splash(0.25, 0.08, 900);
    } else if (ev.type === 'wait') {
      readout = 'A turn of tide slips by. Gulls settle on the bollards.';
    }
  }
  syncActors();
  refreshHUD(readout);
  if (state.status !== 'playing') endDock();
  return { events };
}
const move = (dx, dy) => doAction({ type: 'move', dx, dy });
const sluice = (type) => doAction({ type, x: selected.x, y: selected.y });

function selectChamber(x, y, announce = true) {
  selected = { x, y };
  syncActors();
  const lvl = levelAt(state, x, y);
  const bargeLvl = levelAt(state, state.x, state.y);
  let note = `Chamber chosen at level ${lvl}. `;
  note += (x === state.x && y === state.y)
    ? 'The barge rides here — E/Q lifts or lowers her own water.'
    : lvl === bargeLvl
      ? 'Equal to the barge — she could cross if she were beside it.'
      : `The barge sits at level ${bargeLvl} — the gate would hold.`;
  if (level.rules.silt && isSilted(state, x, y)) {
    note += ' Silt heaps this chamber — the first raise only clears it.';
  }
  if (level.rules.leak && isLeakCell(level, x, y)) {
    note += ` The crack weeps here — it drains in ${leakIn(state)} turns.`;
  }
  if (level.rules.tide && x === state.parsed.exit.x && y === state.parsed.exit.y) {
    note += ` The tide sets this gate to level ${tideNext(state)} in ${tideIn(state)} turns.`;
  }
  refreshHUD(announce ? note : undefined);
  if (announce) sfx.select();
}

// ---------------- input ----------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing') return;
  audio();
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(world.hitMeshes, false);
  if (!hits.length) return;
  const { x, y } = hits[0].object.userData;
  const adjacent = Math.abs(x - state.x) + Math.abs(y - state.y) === 1;
  if (adjacent && !e.shiftKey) {
    if (levelAt(state, x, y) === levelAt(state, state.x, state.y)) {
      move(x - state.x, y - state.y);
    } else {
      // Named denial, and the chamber is chosen so E/Q can fix it.
      selectChamber(x, y, false);
      move(x - state.x, y - state.y);
    }
  } else {
    selectChamber(x, y);
  }
});
document.querySelectorAll('.step-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const [dx, dy] = btn.dataset.step.split(',').map(Number);
    move(dx, dy);
  });
});
$('raise-btn').addEventListener('click', () => sluice('raise'));
$('lower-btn').addEventListener('click', () => sluice('lower'));
$('wait-btn').addEventListener('click', () => doAction({ type: 'wait' }));
$('restart-btn').addEventListener('click', () => startDock(level.n));
$('menu-btn').addEventListener('click', toMenu);
$('play-btn').addEventListener('click', () => {
  audio();
  const next = LEVELS.find((l) => l.n <= save.unlocked && !save.ranks[l.n]);
  startDock(next ? next.n : Math.min(save.unlocked, LEVELS.length));
});
$('how-btn').addEventListener('click', () => show('how'));
$('settings-btn').addEventListener('click', () => { syncSettings(); show('settings'); });
document.querySelectorAll('.close-btn').forEach((btn) => {
  btn.addEventListener('click', () => show(mode === 'menu' ? 'menu' : null));
});
function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  show('pause');
}
function resume() {
  if (mode !== 'paused') return;
  mode = 'playing';
  show(null);
}
$('pause-btn').addEventListener('click', pauseGame);
$('resume-btn').addEventListener('click', resume);
$('pause-restart-btn').addEventListener('click', () => startDock(level.n));
$('pause-menu-btn').addEventListener('click', toMenu);
$('next-btn').addEventListener('click', () => {
  if (state.status === 'won' && level.n < LEVELS.length) startDock(level.n + 1);
  else if (state.status === 'won') toMenu();
  else startDock(level.n);
});
$('end-retry-btn').addEventListener('click', () => startDock(level.n));
$('end-menu-btn').addEventListener('click', toMenu);
function toggleMute() {
  save.sound = !save.sound;
  persist();
  syncSettings();
  refreshHUD(save.sound ? 'Harbour sounds return.' : 'Quiet over the dock.');
}
$('mute-btn').addEventListener('click', toggleMute);

function syncSettings() {
  $('set-sound').checked = save.sound;
  $('set-volume').value = Math.round(save.volume * 100);
  $('set-shake').checked = save.shake;
  $('set-flash').checked = save.flash;
  $('mute-btn').textContent = save.sound ? 'Snd' : 'Mut';
}
$('set-sound').addEventListener('change', (e) => { save.sound = e.target.checked; persist(); syncSettings(); });
$('set-volume').addEventListener('input', (e) => { save.volume = e.target.value / 100; persist(); });
$('set-shake').addEventListener('change', (e) => { save.shake = e.target.checked; persist(); });
$('set-flash').addEventListener('change', (e) => { save.flash = e.target.checked; persist(); });

addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    if (mode === 'playing') toMenu();
    else if (mode === 'paused') resume();
    else show('menu');
    return;
  }
  if (mode === 'paused') {
    if (key === 'p' || key === 'enter') resume();
    return;
  }
  if (mode !== 'playing') return;
  if (key === 'arrowup') { e.preventDefault(); move(0, -1); }
  else if (key === 'arrowdown') { e.preventDefault(); move(0, 1); }
  else if (key === 'arrowleft') { e.preventDefault(); move(-1, 0); }
  else if (key === 'arrowright') { e.preventDefault(); move(1, 0); }
  else if (key === 'e' || key === '+' || key === '=') sluice('raise');
  else if (key === 'q' || key === '-' || key === '_') sluice('lower');
  else if (key === '.') doAction({ type: 'wait' });
  else if (key === 'r') startDock(level.n);
  else if (key === 'p') pauseGame();
  else if (key === 'm') toggleMute();
});

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------- animation ----------------
const clock = new THREE.Clock();
let elapsed = 0;
let smokeTimer = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  if (world) {
    // water levels ease toward their targets with a gentle bob
    for (const [key, water] of world.waters) {
      const target = water.userData.targetY ?? water.position.y;
      water.position.y += (target - water.position.y) * Math.min(1, dt * 5);
      const [cx, cy] = key.split(',').map(Number);
      water.position.y += Math.sin(elapsed * 1.7 + cx * 1.3 + cy * 2.1) * 0.0009;
    }
    if (world.sea) world.sea.position.y = -0.66 + Math.sin(elapsed * 0.8) * 0.05;
    if (world.seaSouth) world.seaSouth.position.y = -0.7 + Math.cos(elapsed * 0.65) * 0.05;
    // barge glide + rock
    if (world.bargeTarget) {
      world.bargePos.lerp(world.bargeTarget, Math.min(1, dt * 4.2));
    }
    world.barge.position.copy(world.bargePos);
    world.barge.position.y += Math.sin(elapsed * 1.9) * 0.035;
    world.barge.rotation.z = Math.sin(elapsed * 1.6) * 0.022;
    world.barge.rotation.x = Math.cos(elapsed * 1.35) * 0.016;
    let dyaw = world.targetYaw - world.bargeYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    world.bargeYaw += dyaw * Math.min(1, dt * 5);
    world.barge.rotation.y = world.bargeYaw;
    // chimney smoke
    smokeTimer -= dt;
    if (smokeTimer <= 0) {
      smokeTimer = 0.34;
      const cp = new THREE.Vector3();
      world.barge.userData.chimney.getWorldPosition(cp);
      cp.y += 0.3;
      spawnParticles(cp, 0xd8d2c4, 2, 0.25, 1.6, 0.85);
    }
    // sluice wheels spin down
    for (const { wheel, spin } of world.wheels.values()) {
      if (Math.abs(spin) > 0.01) {
        wheel.rotation.z += spin * dt;
      }
    }
    for (const entry of world.wheels.values()) entry.spin *= Math.pow(0.02, dt);
    // leak tell: drips fall from the crack into the puddle;
    // the gate float rides the gate chamber's water; the
    // pennant flutters over the way out.
    for (const d of world.leakDrips || []) {
      const f = (elapsed * 0.85 + d.phase) % 1;
      d.drip.position.y = d.top + (d.bottom - d.top) * f * f;
      d.drip.visible = f < 0.94;
    }
    if (world.gateFloat && state) {
      const gateWater = world.waters.get(
        world.parsed.exit.x + ',' + world.parsed.exit.y);
      if (gateWater) world.gateFloat.position.y = gateWater.position.y + 0.1;
    }
    if (world.pennant) {
      world.pennant.rotation.y = Math.sin(elapsed * 2.6) * 0.28;
      world.pennant.scale.y = 1 + Math.sin(elapsed * 3.4) * 0.06;
    }
    // sea-gate marker: ring bobs + breathes, chevrons stream
    // east through the arch (held still under reduced flash)
    if (world.gateRing) {
      const amp = save.flash ? 0 : 1;
      const bob = Math.sin(elapsed * 2.2) * 0.09 * amp;
      world.gateRing.position.y = 1.72 + bob;
      world.gateRingInner.position.y = 1.72 + bob;
      const breathe = 1 + Math.sin(elapsed * 2.2) * 0.07 * amp;
      world.gateRing.scale.set(breathe, breathe, 1);
      world.gateChevrons.forEach((ch, i) => {
        const f = ((elapsed * 0.55 + i / 3) % 1);
        ch.position.x = world.gateEp.x - 0.35 + f * 2.6;
        ch.position.y = 1.72 + Math.sin(elapsed * 2.2 + i) * 0.05 * amp;
        ch.material.opacity = 1;
      });
      const gw = world.waters.get(
        world.parsed.exit.x + ',' + world.parsed.exit.y);
      if (gw && world.gateChannel) {
        world.gateChannel.position.y = gw.position.y + 0.09;
      }
    }
    for (const m of world.markers || []) {
      const amp = save.flash ? 0 : 1;
      m.sp.position.y = m.baseY + Math.sin(elapsed * 2.4 + m.phase) * 0.09 * amp;
      if (m.ring) {
        const sc = 1 + Math.sin(elapsed * 2.4 + m.phase) * 0.08 * amp;
        m.sp.scale.set(sc, sc, 1);
      }
    }
    if (world.barge.userData.flag) {
      world.barge.userData.flag.rotation.y = Math.sin(elapsed * 3.1) * 0.3;
    }
    // selection chevron bob + frame pulse
    world.chevron.position.y = 1.15 + Math.sin(elapsed * 3.2) * 0.13;
    world.chevron.rotation.y = elapsed * 1.4;
    const pulse = save.flash ? 1 : 1 + Math.sin(elapsed * 3.2) * 0.025;
    world.selFrame.scale.set(pulse, 1, pulse);
    // gulls circle and flap
    for (const g of world.gulls) {
      const a = elapsed * g.speed + g.phase;
      g.gull.position.set(
        Math.cos(a) * g.radius, g.height + Math.sin(elapsed * 0.9 + g.phase) * 0.7,
        Math.sin(a) * g.radius - 4);
      g.gull.rotation.y = -a;
      const flap = Math.sin(elapsed * 7 + g.phase * 3) * 0.55;
      g.wl.rotation.z = Math.PI / 2.25 + flap;
      g.wr.rotation.z = -Math.PI / 2.25 - flap;
    }
    for (const cloud of world.clouds) {
      cloud.position.x += dt * 0.35;
      if (cloud.position.x > 52) cloud.position.x = -52;
    }
  }
  updateParticles(dt);
  // camera: menu drifts gently; play framing is steady
  const drift = mode === 'menu' ? Math.sin(elapsed * 0.11) * 1.6 : 0;
  const desired = camPos.clone();
  desired.x += drift;
  camera.position.lerp(desired, Math.min(1, dt * 2.4));
  const look = camTarget.clone();
  if (trauma > 0.001) {
    look.x += (Math.random() - 0.5) * trauma * 0.7;
    look.y += (Math.random() - 0.5) * trauma * 0.5;
    trauma *= Math.pow(0.001, dt);
  }
  camera.lookAt(look);
  renderer.render(scene, camera);
}

// ---------------- boot ----------------
syncSettings();
const startLevel = Number(params.get('level'));
if (startLevel >= 1 && startLevel <= LEVELS.length) {
  save.unlocked = Math.max(save.unlocked, startLevel);
  startDock(startLevel);
  camera.position.copy(camPos);
} else {
  toMenu();
  camera.position.copy(camPos);
}
animate();

// Test hook (render-check / screenshots / live playtest).
window.__drydock = {
  version: VERSION,
  state: () => ({
    mode,
    level: level.n,
    turn: state.turn,
    status: state.status,
    x: state.x,
    y: state.y,
    levels: state.levels.slice(),
    selected: { ...selected },
    par: level.par,
    limit: level.limit,
  }),
  start: (n) => startDock(n),
  act: (action) => doAction(action),
  select: (x, y) => selectChamber(x, y),
};
