import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { clone as skeletonClone } from './lib/utils/SkeletonUtils.js';

/* =====================================================
   砲塔大戰骷髏 3D — Three.js + 免費 CC0 模型 + Web Audio 合成音效
   模型來源：KayKit Skeletons（骷髏，含動畫）、Kenney Tower Defense Kit（砲塔）
   格子座標：col 0..8（x = col-4）、row 0..4（z = row-2）
   骷髏從右邊（+x）進場、往左走；房子在左邊
===================================================== */

const COLS = 9, ROWS = 5;
const colX = c => c - 4;
const rowZ = r => r - 2;

// ---------- 基本場景 ----------
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ecdf0);
scene.fog = new THREE.Fog(0x8ecdf0, 24, 46);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0.4, 8.6, 9.6);
camera.lookAt(0.4, -0.4, -0.4);

const hemi = new THREE.HemisphereLight(0xdff3ff, 0x4a7a3a, 0.85);
scene.add(hemi);
const sunlight = new THREE.DirectionalLight(0xfff2d0, 1.5);
sunlight.position.set(-6, 12, 6);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -10; sunlight.shadow.camera.right = 10;
sunlight.shadow.camera.top = 10; sunlight.shadow.camera.bottom = -8;
scene.add(sunlight);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- 場地 ----------
function lam(color) { return new THREE.MeshLambertMaterial({ color }); }
function buildYard() {
  const yard = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 40),
    new THREE.MeshLambertMaterial({ color: 0x4e8c36 })
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.02;
  base.receiveShadow = true;
  yard.add(base);

  const matA = new THREE.MeshLambertMaterial({ color: 0x7ec850 });
  const matB = new THREE.MeshLambertMaterial({ color: 0x6bb544 });
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), (r + c) % 2 ? matA : matB);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(colX(c), 0, rowZ(r));
      tile.receiveShadow = true;
      yard.add(tile);
    }
  }

  // 墓園土路（殭屍入場區），細節物件由 buildScenery() 擺放
  const road = new THREE.Mesh(new THREE.PlaneGeometry(4.5, ROWS + 1.6), new THREE.MeshLambertMaterial({ color: 0x6b5744 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(7.2, 0.005, 0);
  road.receiveShadow = true;
  yard.add(road);

  scene.add(yard);
}
buildYard();

const hoverTile = new THREE.Mesh(
  new THREE.PlaneGeometry(0.98, 0.98),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
);
hoverTile.rotation.x = -Math.PI / 2;
hoverTile.position.y = 0.01;
hoverTile.visible = false;
scene.add(hoverTile);

const pickPlane = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS), new THREE.MeshBasicMaterial({ visible: false }));
pickPlane.rotation.x = -Math.PI / 2;
scene.add(pickPlane);

// ---------- Web Audio 音效 ----------
let AC = null, muted = false, musicOn = true;
function ensureAudio() {
  if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
  if (AC.state === 'suspended') AC.resume();
}
function tone({ freq = 440, end = null, dur = 0.15, type = 'sine', vol = 0.2, delay = 0 }) {
  if (!AC || muted) return;
  const t0 = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (end) o.frequency.exponentialRampToValueAtTime(end, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise({ dur = 0.2, vol = 0.25, freq = 800, q = 1, delay = 0 }) {
  if (!AC || muted) return;
  const t0 = AC.currentTime + delay;
  const len = Math.max(1, Math.floor(AC.sampleRate * dur));
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(AC.destination);
  src.start(t0);
}
const sfx = {
  sun()    { tone({ freq: 660, dur: 0.1, type: 'sine', vol: 0.22 }); tone({ freq: 990, dur: 0.16, type: 'sine', vol: 0.18, delay: 0.07 }); },
  plant()  { noise({ dur: 0.12, vol: 0.3, freq: 300, q: 0.8 }); tone({ freq: 180, end: 90, dur: 0.12, type: 'triangle', vol: 0.25 }); },
  shovel() { noise({ dur: 0.15, vol: 0.3, freq: 500, q: 0.7 }); },
  shoot()  { tone({ freq: 900, end: 320, dur: 0.09, type: 'square', vol: 0.08 }); },
  hit()    { noise({ dur: 0.06, vol: 0.22, freq: 1200, q: 2 }); },
  chomp()  { noise({ dur: 0.1, vol: 0.28, freq: 350, q: 1.2 }); tone({ freq: 120, end: 70, dur: 0.1, type: 'sawtooth', vol: 0.1 }); },
  groan()  { tone({ freq: 95, end: 62, dur: 0.7, type: 'sawtooth', vol: 0.07 }); },
  boom()   { noise({ dur: 0.6, vol: 0.5, freq: 120, q: 0.4 }); tone({ freq: 90, end: 35, dur: 0.5, type: 'sine', vol: 0.4 }); },
  mower()  { tone({ freq: 70, end: 140, dur: 1.1, type: 'sawtooth', vol: 0.18 }); noise({ dur: 1.0, vol: 0.15, freq: 250, q: 0.5 }); },
  cannon() { noise({ dur: 0.25, vol: 0.4, freq: 150, q: 0.5 }); tone({ freq: 130, end: 45, dur: 0.25, type: 'sine', vol: 0.3 }); },
  catapult() { tone({ freq: 90, dur: 0.08, type: 'square', vol: 0.15 }); tone({ freq: 70, dur: 0.1, type: 'square', vol: 0.15, delay: 0.09 }); noise({ dur: 0.35, vol: 0.2, freq: 500, q: 0.6, delay: 0.15 }); },
  flame()  { noise({ dur: 0.08, vol: 0.18, freq: 900, q: 1.2 }); tone({ freq: 450, end: 180, dur: 0.08, type: 'sawtooth', vol: 0.06 }); },
  zombieDie() { tone({ freq: 140, end: 50, dur: 0.4, type: 'sawtooth', vol: 0.12 }); noise({ dur: 0.25, vol: 0.15, freq: 600, q: 0.8 }); },
  wave()   { tone({ freq: 220, dur: 0.25, type: 'square', vol: 0.15 }); tone({ freq: 330, dur: 0.25, type: 'square', vol: 0.15, delay: 0.22 }); tone({ freq: 440, dur: 0.4, type: 'square', vol: 0.15, delay: 0.44 }); },
  win()    { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.2, delay: i * 0.16 })); },
  lose()   { [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, dur: 0.42, type: 'sawtooth', vol: 0.16, delay: i * 0.3 })); },
};

let musicTimer = null;
const MELODY = [392, 440, 494, 587, 494, 440, 392, 330, 392, 494, 587, 659, 587, 494, 440, 392];
const BASS   = [196, 196, 147, 147, 165, 165, 196, 196];
function startMusic() {
  stopMusic();
  if (!AC) return;
  let step = 0;
  musicTimer = setInterval(() => {
    if (muted || !musicOn || state !== 'playing') { step++; return; }
    tone({ freq: MELODY[step % MELODY.length], dur: 0.22, type: 'triangle', vol: 0.05 });
    if (step % 2 === 0) tone({ freq: BASS[(step / 2) % BASS.length], dur: 0.4, type: 'sine', vol: 0.06 });
    step++;
  }, 280);
}
function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

// ---------- 3D 模型載入（CC0 圖庫） ----------
const ASSET_LIST = {
  minion:     'assets/Skeleton_Minion.glb',
  rogue:      'assets/Skeleton_Rogue.glb',
  warrior:    'assets/Skeleton_Warrior.glb',
  mage:       'assets/Skeleton_Mage.glb',
  knight:     'assets/Knight.glb',
  barbarian:  'assets/Barbarian.glb',
  ballista:   'assets/weapon-ballista.glb',
  turret:     'assets/weapon-turret.glb',
  cannon:     'assets/weapon-cannon.glb',
  catapult:   'assets/weapon-catapult.glb',
  crystal:    'assets/detail-crystal-large.glb',
  rocks:      'assets/detail-rocks-large.glb',
  cannonball: 'assets/weapon-ammo-cannonball.glb',
  boulder:    'assets/weapon-ammo-boulder.glb',
  arrow:      'assets/weapon-ammo-arrow.glb',
  // 造景（KayKit Halloween Bits + City Builder Bits，CC0）
  sc_house:      'assets/scenery/building_A_withoutBase.gltf',
  sc_houseFar:   'assets/scenery/building_D_withoutBase.gltf',
  sc_fence:      'assets/scenery/fence.gltf',
  sc_pillar:     'assets/scenery/fence_pillar.gltf',
  sc_crypt:      'assets/scenery/crypt.gltf',
  sc_graveA:     'assets/scenery/grave_A.gltf',
  sc_graveB:     'assets/scenery/grave_B.gltf',
  sc_gravestone: 'assets/scenery/gravestone.gltf',
  sc_gravemark:  'assets/scenery/gravemarker_A.gltf',
  sc_treeDeadL:  'assets/scenery/tree_dead_large.gltf',
  sc_treeDeadM:  'assets/scenery/tree_dead_medium.gltf',
  sc_pineOrgL:   'assets/scenery/tree_pine_orange_large.gltf',
  sc_pineOrgM:   'assets/scenery/tree_pine_orange_medium.gltf',
  sc_pineYelL:   'assets/scenery/tree_pine_yellow_large.gltf',
  sc_pumpkinO:   'assets/scenery/pumpkin_orange_small.gltf',
  sc_pumpkinY:   'assets/scenery/pumpkin_yellow_small.gltf',
  sc_jack:       'assets/scenery/pumpkin_orange_jackolantern.gltf',
  sc_lantern:    'assets/scenery/lantern_standing.gltf',
  sc_floorDirt:  'assets/scenery/floor_dirt.gltf',
  sc_floorGrave: 'assets/scenery/floor_dirt_grave.gltf',
};
const MODELS = {}; // key -> { scene, clips, height }

function measure(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  return { h: box.max.y - box.min.y, w: Math.max(box.max.x - box.min.x, box.max.z - box.min.z), minY: box.min.y };
}

async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const keys = Object.keys(ASSET_LIST);
  let done = 0;
  await Promise.all(keys.map(async k => {
    const gltf = await loader.loadAsync(ASSET_LIST[k]);
    MODELS[k] = { scene: gltf.scene, clips: gltf.animations, size: measure(gltf.scene) };
    done++;
    onProgress(done, keys.length);
  }));
  // 動畫名稱列表（除錯參考）
  console.log('skeleton clips:', MODELS.minion.clips.map(c => c.name));
}

// 靜態模型複製（砲塔、石牆、水晶）
function cloneStatic(key, { height = null, width = null, tint = null, faceX = false } = {}) {
  const asset = MODELS[key];
  const inst = asset.scene.clone(true);
  inst.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.material = o.material.clone();
      if (tint) {
        // Kenney 貼圖顏色蓋不掉（乘法混色），直接拿掉貼圖用純色
        o.material.map = null;
        o.material.color.set(tint);
        o.material.needsUpdate = true;
      }
    }
  });
  const s = height ? height / asset.size.h : width / asset.size.w;
  inst.scale.setScalar(s);
  if (faceX) inst.rotation.y = Math.PI / 2; // Kenney 武器模型面向 +z → 轉向 +x
  const g = new THREE.Group();
  inst.position.y = -asset.size.minY * s; // 底部貼地
  g.add(inst);
  g.userData.inner = inst;
  return g;
}

// ---------- 背景造景（模型載入後擺放） ----------
function placeProp(key, x, z, { h = null, w = null, rotY = 0, y = 0 } = {}) {
  const g = cloneStatic(key, { height: h, width: w });
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  scene.add(g);
  return g;
}

function buildScenery() {
  // 左邊的家（City Builder 小屋，門面朝草地）
  placeProp('sc_house', -6.8, 0.2, { h: 3.6, rotY: Math.PI / 2 });
  placeProp('sc_houseFar', -7.6, -4.6, { h: 3.0, rotY: Math.PI / 2 }); // 後面鄰居，做景深
  placeProp('sc_lantern', -5.5, 1.1, { h: 1.3 });
  // 家門口的南瓜
  placeProp('sc_jack', -5.0, 2.85, { h: 0.55, rotY: 0.9 });
  placeProp('sc_pumpkinO', -4.75, -2.85, { h: 0.4, rotY: 2.1 });
  placeProp('sc_pumpkinY', -5.3, 2.25, { h: 0.35, rotY: 4.0 });

  // 後方鐵圍籬 + 石柱
  for (let x = -4.6; x <= 8.2; x += 1.32) {
    placeProp('sc_fence', x, -3.15, { w: 1.32 });
  }
  for (const px of [-5.3, 1.0, 8.9]) {
    placeProp('sc_pillar', px, -3.15, { h: 1.15 });
  }

  // 右邊墓園（怪物出沒區）— 避開 z -2.4~2.4 的行走路線
  placeProp('sc_crypt', 9.0, -1.4, { h: 2.5, rotY: -Math.PI / 2 });
  placeProp('sc_graveA', 6.1, -2.95, { h: 0.85, rotY: -Math.PI / 2 + 0.15 });
  placeProp('sc_graveB', 7.0, 2.95, { h: 0.8, rotY: -Math.PI / 2 - 0.2 });
  placeProp('sc_gravestone', 7.9, -2.9, { h: 0.9, rotY: -Math.PI / 2 });
  placeProp('sc_gravemark', 5.6, 2.9, { h: 0.7, rotY: -Math.PI / 2 + 0.4 });
  placeProp('sc_treeDeadL', 8.5, 3.2, { h: 2.8 });
  placeProp('sc_treeDeadM', 5.2, -3.7, { h: 2.0, rotY: 1.2 });
  placeProp('sc_lantern', 5.1, -2.85, { h: 1.4 });
  // 土路上的地磚細節（扁平、怪物直接走過）
  placeProp('sc_floorDirt', 6.3, 0.5, { w: 1.3, y: 0.012 });
  placeProp('sc_floorGrave', 7.4, -1.5, { w: 1.3, y: 0.012, rotY: Math.PI / 2 });
  placeProp('sc_floorDirt', 6.9, 2.3, { w: 1.1, y: 0.012, rotY: Math.PI });

  // 周圍的秋季松樹（後排 + 側邊）
  placeProp('sc_pineOrgL', -4.0, -5.6, { h: 3.4 });
  placeProp('sc_pineOrgM', -2.4, -5.0, { h: 2.3, rotY: 2.0 });
  placeProp('sc_pineYelL', 2.2, -5.9, { h: 3.6, rotY: 1.1 });
  placeProp('sc_pineOrgL', 6.3, -5.5, { h: 3.1, rotY: 3.6 });
  placeProp('sc_pineYelL', -6.6, 4.7, { h: 3.2, rotY: 0.6 });
  placeProp('sc_pineOrgM', -1.8, 6.4, { h: 2.5, rotY: 5.1 });
}

// 骷髏角色複製（含骨骼動畫）
// KayKit 角色共用同一套骨架，但各模型 bind pose 的 bbox 差很大（Minion 量出來只有 1.04），
// 不能用個別 bbox 正規化 — 用固定基準高度 2.75 統一縮放
const CHAR_REF_H = 2.75;
function cloneMonster(key, height, tint = null) {
  const asset = MODELS[key];
  const inst = skeletonClone(asset.scene);
  inst.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.castShadow = true;
      o.material = o.material.clone();
      if (tint) o.material.color.multiply(new THREE.Color(tint)); // 乘法染色（變暗系）
    }
  });
  const s = height / CHAR_REF_H;
  inst.scale.setScalar(s);
  inst.rotation.y = -Math.PI / 2; // KayKit 角色面向 +z → 轉向 -x（前進方向）
  const g = new THREE.Group();
  g.add(inst);

  const mixer = new THREE.AnimationMixer(inst);
  const find = (...res) => {
    for (const re of res) {
      const c = asset.clips.find(c => re.test(c.name));
      if (c) return mixer.clipAction(c);
    }
    return null;
  };
  const actions = {
    walk:   find(/^walking_a$/i, /walking/i, /walk/i, /running/i, /idle/i),
    attack: find(/melee_attack_chop/i, /attack_chop/i, /melee_attack/i, /attack/i, /punch/i),
    death:  find(/^death_a$/i, /death/i, /die/i),
  };
  return { mesh: g, inner: inst, mixer, actions };
}

// ---------- 程序化小物件 ----------
function makeMower() {
  const g = new THREE.Group();
  const bodyM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.34), lam(0xc62828));
  bodyM.castShadow = true;
  bodyM.position.y = 0.22;
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.2), lam(0x333333));
  engine.castShadow = true;
  engine.position.set(0.05, 0.4, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 6), lam(0x777777));
  handle.rotation.z = 0.8;
  handle.position.set(-0.32, 0.42, 0);
  g.add(bodyM, engine, handle);
  for (const [wx, wz] of [[0.16, 0.17], [0.16, -0.17], [-0.16, 0.17], [-0.16, -0.17]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), lam(0x222222));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.09, wz);
    g.add(wheel);
  }
  return g;
}

function makeSunMesh() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.24, 1),
    new THREE.MeshLambertMaterial({ color: 0xffd738, emissive: 0xffaa00, emissiveIntensity: 0.7 })
  );
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe680, transparent: true, opacity: 0.3, depthWrite: false })
  );
  const hitArea = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  g.add(core, glow, hitArea);
  g.userData.core = core;
  return g;
}

// ---------- 砲塔／怪物設定 ----------
// minLevel：該關卡（含）之後才可使用 — 每 5 關解鎖一種新武器
// shoot 規格：interval 射速、proj 彈種、dmg 直擊傷害、speed 彈速、slow 減速秒數、
//             aoe 濺射（radius 範圍 / dmg 濺射傷害）、arc 拋物線（打同排最遠目標）、sound 音效
const PLANT_TYPES = {
  sunflower:  { name: '能量水晶', emoji: '💎', cost: 50,  cooldown: 5,  hp: 300, minLevel: 1,
                build: () => cloneStatic('crystal', { height: 0.75 }) },
  peashooter: { name: '弩砲',     emoji: '🏹', cost: 100, cooldown: 5,  hp: 300, minLevel: 1,
                shoot: { interval: 1.4, proj: 'arrow', dmg: 20, speed: 8, sound: 'shoot' },
                build: () => cloneStatic('ballista', { height: 0.72, faceX: true }) },
  snowpea:    { name: '寒冰機砲', emoji: '❄️', cost: 175, cooldown: 5,  hp: 300, minLevel: 1,
                shoot: { interval: 1.4, proj: 'ice', dmg: 20, speed: 8, slow: 5, sound: 'shoot' },
                build: () => cloneStatic('turret', { height: 0.7, faceX: true, tint: 0x8fd4f0 }) },
  wallnut:    { name: '巨石牆',   emoji: '🪨', cost: 50,  cooldown: 20, hp: 4000, minLevel: 1,
                build: () => cloneStatic('rocks', { height: 0.72, tint: 0x8a8f99 }) },
  cherry:     { name: '爆裂炸彈', emoji: '💣', cost: 150, cooldown: 30, hp: 9999, minLevel: 1,
                build: () => cloneStatic('cannonball', { width: 0.55 }) },
  cannon:     { name: '加農砲',   emoji: '💥', cost: 200, cooldown: 7,  hp: 300, minLevel: 5,
                shoot: { interval: 3, proj: 'cannonball', dmg: 70, speed: 6, aoe: { radius: 1.0, dmg: 45 }, sound: 'cannon' },
                build: () => cloneStatic('cannon', { height: 0.72, faceX: true }) },
  catapult:   { name: '投石機',   emoji: '☄️', cost: 250, cooldown: 10, hp: 300, minLevel: 10,
                shoot: { interval: 4, proj: 'boulder', dmg: 90, speed: 5, aoe: { radius: 1.1, dmg: 60 }, arc: true, sound: 'catapult' },
                build: () => cloneStatic('catapult', { height: 0.78, faceX: true }) },
  flameturret:{ name: '烈焰機砲', emoji: '🔥', cost: 275, cooldown: 8,  hp: 300, minLevel: 15,
                shoot: { interval: 0.5, proj: 'flame', dmg: 15, speed: 10, sound: 'flame' },
                build: () => cloneStatic('turret', { height: 0.7, faceX: true }) }, // 原色就是紅的
};
const PLANT_ORDER = ['sunflower', 'peashooter', 'snowpea', 'wallnut', 'cherry', 'cannon', 'catapult', 'flameturret'];

// minLevel：該關卡（含）之後才會出現 — 每 5 關新增一種怪物
const ZOMBIE_TYPES = {
  minion:    { label: '骷髏小兵', model: 'minion',    hp: 200,  speed: 0.26, height: 1.25, minLevel: 1 },
  rogue:     { label: '骷髏盜賊', model: 'rogue',     hp: 560,  speed: 0.28, height: 1.28, minLevel: 1 },  // 路障級
  warrior:   { label: '骷髏戰士', model: 'warrior',   hp: 1300, speed: 0.2,  height: 1.35, minLevel: 1 },  // 鐵桶級
  mage:      { label: '骷髏法師', model: 'mage',      hp: 350,  speed: 0.42, height: 1.3,  minLevel: 5 },  // 快速兵
  knight:    { label: '詛咒騎士', model: 'knight',    hp: 2000, speed: 0.17, height: 1.4,  minLevel: 10 }, // 重甲坦克
  barbarian: { label: '狂戰士',   model: 'barbarian', hp: 800,  speed: 0.36, height: 1.35, minLevel: 15, eatMul: 1.8 }, // 快又啃得兇
  giant:     { label: '巨人骷髏', model: 'warrior',   hp: 3500, speed: 0.13, height: 2.15, minLevel: 20, eatMul: 2.5, tint: 0x9a8fb8 }, // 迷你 boss
};

// ---------- 難度 ----------
const DIFFICULTY = {
  easy: {
    label: '簡單', sun0: 250, skySunMin: 4.5, skySunMax: 7.5, produceEvery: 12,
    total: l => 10 + (l - 1) * 5, first: 24, intMax: 13, intMin: 5.5,
    speedMul: 0.85, eatDps: 70, rogueP: 0.12, warriorP: 0.08, mageP: 0.08, finalExtra: 3,
  },
  normal: {
    label: '普通', sun0: 175, skySunMin: 6, skySunMax: 9, produceEvery: 15,
    total: l => 14 + (l - 1) * 7, first: 17, intMax: 10.5, intMin: 3.8,
    speedMul: 1.0, eatDps: 90, rogueP: 0.2, warriorP: 0.12, mageP: 0.1, finalExtra: 4,
  },
  hard: {
    label: '困難', sun0: 150, skySunMin: 7, skySunMax: 11, produceEvery: 16,
    total: l => 20 + (l - 1) * 10, first: 12, intMax: 8.5, intMin: 2.6,
    speedMul: 1.15, eatDps: 110, rogueP: 0.3, warriorP: 0.2, mageP: 0.14, finalExtra: 6,
  },
};
let diffKey = 'normal';
const diff = () => DIFFICULTY[diffKey];

// ---------- 計分與全球排行榜（Vercel API + GitHub Gist 資料庫） ----------
const DIFF_MULT = { easy: 1, normal: 1.5, hard: 2 };
const BOARD_API = 'https://tower-skeleton-board.vercel.app/api/board';
const BOARD_CACHE_KEY = 'pvz3d_board_cache'; // 只是離線時的顯示快取，真資料在雲端
const NAME_KEY = 'pvz3d_name';
let runScore = 0;
let runId = null; // 一次 run（選難度→輸掉）的識別碼；null = 沒有進行中的 run
let boardCache = (() => {
  try { const b = JSON.parse(localStorage.getItem(BOARD_CACHE_KEY)); if (Array.isArray(b)) return b; } catch (e) { /* ignore */ }
  return [];
})();

function getName() { return localStorage.getItem(NAME_KEY) || '無名英雄'; }
function addScore(n) {
  runScore += Math.round(n);
  refreshLevelLabel();
}
function refreshLevelLabel() {
  ui.levellabel.textContent = `第 ${level} 關 · ${diff().label} · ⭐ ${runScore.toLocaleString()}`;
}
function cacheBoard(entries) {
  boardCache = entries || [];
  try { localStorage.setItem(BOARD_CACHE_KEY, JSON.stringify(boardCache)); } catch (e) { /* ignore */ }
}
async function fetchBoard() {
  const r = await fetch(BOARD_API, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const data = await r.json();
  cacheBoard(data.entries);
  return boardCache;
}
function setName(raw) {
  const name = String(raw).trim().slice(0, 12) || '無名英雄';
  try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* ignore */ }
  return name;
}
let lastRunSnapshot = null; // 最近一次上傳過的 run 資料 — 結算畫面改名後重送同一筆用
async function postScore(snap) {
  const r = await fetch(BOARD_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: snap.id, name: getName(), score: snap.score, level: snap.level, diff: snap.diff }),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const data = await r.json();
  cacheBoard(data.entries);
  return data.rank || null;
}
// 把目前這次 run 上傳排行榜（同一 run 重複提交會更新同一筆）；回傳名次或 null
async function submitRun() {
  if (!runId || runScore <= 0) return null;
  lastRunSnapshot = { id: String(runId), score: runScore, level, diff: diffKey };
  return postScore(lastRunSnapshot);
}
function boardRowsHtml(entries, myId) {
  const medal = ['🥇', '🥈', '🥉'];
  return '<tr><th>#</th><th>名稱</th><th>難度</th><th>關卡</th><th>分數</th><th>日期</th></tr>' +
    entries.map((e, i) =>
      `<tr class="${e.id === myId ? 'me' : ''}"><td>${medal[i] || i + 1}</td><td>${escapeHtml(e.name)}</td>` +
      `<td>${DIFFICULTY[e.diff] ? DIFFICULTY[e.diff].label : e.diff}</td><td>${e.level}</td>` +
      `<td>${e.score.toLocaleString()}</td><td>${e.date}</td></tr>`
    ).join('');
}
async function renderBoard() {
  const table = document.getElementById('boardtable');
  table.innerHTML = '<tr><td class="empty">🌐 排行榜載入中…</td></tr>';
  let entries, offline = false;
  try {
    entries = await fetchBoard();
  } catch (e) {
    entries = boardCache; // 離線 → 用上次快取
    offline = true;
  }
  if (!entries.length) {
    table.innerHTML = `<tr><td class="empty">${offline ? '連不上排行榜伺服器，晚點再試。' : '還沒有紀錄 — 打一場就有了！'}</td></tr>`;
    return;
  }
  table.innerHTML = boardRowsHtml(entries, String(runId)) +
    (offline ? '<tr><td class="empty" colspan="6">⚠️ 離線中，顯示的是上次抓到的榜單</td></tr>' : '');
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- 遊戲狀態 ----------
let state = 'menu';
let level = 1;
let sun = 150;
let grid, plants, zombies, peas, suns, mowers, effects;
let selectedPlant = null, shovelMode = false;
let cooldowns = {};
let spawnTotal, spawnCount, spawnTimer, finalWaveDone, skySunTimer, groanTimer;
let elapsed = 0;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

// ---------- UI ----------
const ui = {
  topbar: document.getElementById('topbar'),
  suncount: document.getElementById('suncount'),
  packets: document.getElementById('packets'),
  shovel: document.getElementById('shovel'),
  mute: document.getElementById('mute'),
  banner: document.getElementById('banner'),
  progresswrap: document.getElementById('progresswrap'),
  progressfill: document.getElementById('progressfill'),
  levellabel: document.getElementById('levellabel'),
  start: document.getElementById('startscreen'),
  win: document.getElementById('winscreen'),
  wintext: document.getElementById('wintext'),
  lose: document.getElementById('losescreen'),
  loadstatus: document.getElementById('loadstatus'),
  diffrow: document.getElementById('diffrow'),
};

function buildPackets() {
  ui.packets.innerHTML = '';
  for (const key of PLANT_ORDER) {
    const p = PLANT_TYPES[key];
    const el = document.createElement('div');
    el.className = 'packet';
    el.dataset.plant = key;
    el.innerHTML = `<span class="emoji">${p.emoji}</span><span class="cost">${p.cost}</span><div class="cd"></div>` +
      (p.minLevel > 1 ? `<div class="lockov"><span>🔒</span><span>Lv${p.minLevel}</span></div>` : '');
    el.title = p.name + (p.minLevel > 1 ? `（第 ${p.minLevel} 關解鎖）` : '');
    el.addEventListener('click', () => {
      ensureAudio();
      if (state !== 'playing') return;
      if (level < p.minLevel) return;
      if (cooldowns[key] > 0 || sun < p.cost) return;
      shovelMode = false;
      selectedPlant = (selectedPlant === key) ? null : key;
      refreshUI();
    });
    ui.packets.appendChild(el);
  }
}
buildPackets();

function refreshUI() {
  ui.suncount.textContent = sun;
  for (const el of ui.packets.children) {
    const key = el.dataset.plant;
    const p = PLANT_TYPES[key];
    const locked = level < p.minLevel;
    el.classList.toggle('locked', locked);
    const lockov = el.querySelector('.lockov');
    if (lockov) lockov.style.display = locked ? 'flex' : 'none';
    el.classList.toggle('selected', selectedPlant === key);
    el.classList.toggle('disabled', !locked && (sun < p.cost || cooldowns[key] > 0));
    el.querySelector('.cd').style.height = cooldowns[key] > 0 ? `${(cooldowns[key] / p.cooldown) * 100}%` : '0%';
  }
  ui.shovel.classList.toggle('selected', shovelMode);
}

let bannerTimeout = null;
function showBanner(text, dur = 2600) {
  ui.banner.textContent = text;
  ui.banner.classList.add('show');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => ui.banner.classList.remove('show'), dur);
}

ui.shovel.addEventListener('click', () => {
  if (state !== 'playing') return;
  shovelMode = !shovelMode;
  selectedPlant = null;
  refreshUI();
});
ui.mute.addEventListener('click', () => {
  muted = !muted;
  ui.mute.textContent = muted ? '🔇' : '🔊';
});

function newRun() { runId = Date.now(); runScore = 0; }
for (const key of ['easy', 'normal', 'hard']) {
  document.getElementById(`diff-${key}`).addEventListener('click', () => {
    ensureAudio();
    diffKey = key;
    newRun();
    startLevel(1);
  });
}
document.getElementById('nextbtn').addEventListener('click', () => { ensureAudio(); startLevel(level + 1); });
document.getElementById('retrybtn').addEventListener('click', () => { ensureAudio(); newRun(); startLevel(level); });
// ---------- 暫停 ----------
function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  document.getElementById('pausestats').textContent = `第 ${level} 關 · ${diff().label} · ⭐ ${runScore.toLocaleString()}`;
  document.getElementById('pausescreen').classList.remove('hidden');
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  document.getElementById('pausescreen').classList.add('hidden');
}
document.getElementById('pausebtn').addEventListener('click', () => { ensureAudio(); pauseGame(); });
document.getElementById('resumebtn').addEventListener('click', resumeGame);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === ' ' || e.key.toLowerCase() === 'p') {
    if (state === 'playing' || state === 'paused') {
      e.preventDefault(); // 空白鍵不要捲動頁面
      state === 'playing' ? pauseGame() : resumeGame();
    }
  }
});

for (const id of ['winmenubtn', 'losemenubtn', 'pausemenubtn']) {
  document.getElementById(id).addEventListener('click', () => {
    clearEntities();
    state = 'menu';
    stopMusic();
    ui.win.classList.add('hidden');
    ui.lose.classList.add('hidden');
    document.getElementById('pausescreen').classList.add('hidden');
    ui.topbar.classList.add('hidden');
    ui.progresswrap.classList.add('hidden');
    ui.levellabel.classList.add('hidden');
    ui.start.classList.remove('hidden');
    updateContinueBtn();
  });
}

// ---------- 關卡流程 ----------
function clearEntities() {
  if (plants) for (const p of plants) scene.remove(p.mesh);
  if (zombies) for (const z of zombies) scene.remove(z.mesh);
  if (peas) for (const p of peas) scene.remove(p.mesh);
  if (suns) for (const s of suns) scene.remove(s.mesh);
  if (mowers) for (const m of mowers) scene.remove(m.mesh);
  if (effects) for (const e of effects) scene.remove(e.mesh);
}

function startLevel(n) {
  clearEntities();
  const D = diff();
  level = n;
  state = 'playing';
  sun = D.sun0;
  grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  plants = []; zombies = []; peas = []; suns = []; mowers = []; effects = [];
  cooldowns = {}; for (const k of PLANT_ORDER) cooldowns[k] = 0;
  selectedPlant = null; shovelMode = false;
  elapsed = 0;

  spawnTotal = D.total(level);
  spawnCount = 0;
  spawnTimer = D.first;
  finalWaveDone = false;
  skySunTimer = 4;
  groanTimer = 6;

  for (let r = 0; r < ROWS; r++) {
    const mesh = makeMower();
    mesh.position.set(-5.05, 0, rowZ(r));
    scene.add(mesh);
    mowers.push({ row: r, mesh, active: false, used: false, x: -5.05 });
  }

  ui.start.classList.add('hidden');
  ui.win.classList.add('hidden');
  ui.lose.classList.add('hidden');
  ui.topbar.classList.remove('hidden');
  ui.progresswrap.classList.remove('hidden');
  ui.levellabel.classList.remove('hidden');
  refreshLevelLabel();
  ui.progressfill.style.width = '0%';
  refreshUI();

  // 這一關剛好有新東西登場 → 顯示解鎖橫幅
  const newStuff = [
    ...PLANT_ORDER.filter(k => PLANT_TYPES[k].minLevel === level).map(k => `${PLANT_TYPES[k].emoji}${PLANT_TYPES[k].name}`),
    ...Object.values(ZOMBIE_TYPES).filter(d => d.minLevel === level).map(d => `💀${d.label}`),
  ];
  if (newStuff.length) showBanner(`🔓 新登場：${newStuff.join('、')}！`, 3400);
  else showBanner('準備蓋砲塔！', 2200);

  // 保存進度（回主選單可以「繼續」，含這次 run 的累積分數）
  try { localStorage.setItem('pvz3d_save', JSON.stringify({ diff: diffKey, level, score: runScore, runId })); } catch (e) { /* 私密模式沒 localStorage */ }

  startMusic();
}

// ---------- 進度保存／繼續 ----------
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem('pvz3d_save'));
    if (s && DIFFICULTY[s.diff] && s.level >= 1) return s;
  } catch (e) { /* ignore */ }
  return null;
}
function updateContinueBtn() {
  const btn = document.getElementById('continuebtn');
  const save = loadSave();
  if (save && save.level > 1) {
    btn.textContent = `▶ 繼續：第 ${save.level} 關（${DIFFICULTY[save.diff].label}）`;
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}
document.getElementById('continuebtn').addEventListener('click', () => {
  ensureAudio();
  const save = loadSave();
  if (!save) return;
  diffKey = save.diff;
  // 接續上次 run 的分數；上次 run 已結束（輸過）就開新 run
  if (save.runId) { runId = save.runId; runScore = save.score || 0; }
  else newRun();
  startLevel(save.level);
});

// ---------- 排行榜 UI ----------
const boardScreen = document.getElementById('boardscreen');
document.getElementById('boardbtn').addEventListener('click', () => {
  document.getElementById('playername').value = getName();
  renderBoard();
  boardScreen.classList.remove('hidden');
});
document.getElementById('boardclosebtn').addEventListener('click', () => boardScreen.classList.add('hidden'));
document.getElementById('playername').addEventListener('change', (e) => {
  e.target.value = setName(e.target.value);
});
let winBaseText = '', loseBaseText = '';
function showWinRank(rank) {
  if (state !== 'win' || !rank) return;
  ui.wintext.textContent = `${winBaseText}（🌐 全球第 ${rank} 名）。下一關怪物會更多、更硬！`;
}
function showLoseRank(rank) {
  document.getElementById('losescore').textContent =
    `${loseBaseText}${rank ? `　🌐 全球第 ${rank} 名！` : '（未進前百）'}`;
}

function winLevel() {
  state = 'win';
  stopMusic();
  sfx.win();
  addScore(100 * level * DIFF_MULT[diffKey]); // 過關獎勵
  winBaseText = `第 ${level} 關（${diff().label}）防守成功！骷髏一隻都沒進門。` +
    `目前累積 ⭐ ${runScore.toLocaleString()} 分`;
  ui.wintext.textContent = `${winBaseText}。下一關怪物會更多、更硬！`;
  document.getElementById('winname').value = getName();
  submitRun()
    .then(showWinRank)
    .catch(() => { /* 離線就先不顯示名次，分數已存在本機進度裡 */ });
  ui.win.classList.remove('hidden');
}

function loseGame() {
  state = 'lose';
  stopMusic();
  sfx.lose();
  const el = document.getElementById('losescore');
  loseBaseText = `本次得分 ⭐ ${runScore.toLocaleString()}`;
  document.getElementById('losename').value = getName();
  if (runScore > 0) {
    el.textContent = `${loseBaseText}　🌐 上傳排行榜中…`;
    submitRun()
      .then(showLoseRank)
      .catch(() => { el.textContent = `${loseBaseText}（離線中，這次成績沒能上傳）`; });
  } else {
    el.textContent = '';
  }
  // run 結束：存檔分數歸零，「繼續」或「重新挑戰」都從新 run 開始
  // （lastRunSnapshot 留著，讓玩家在結算畫面改名還能更新榜上這筆）
  runId = null;
  try { localStorage.setItem('pvz3d_save', JSON.stringify({ diff: diffKey, level })); } catch (e) { /* ignore */ }
  ui.lose.classList.remove('hidden');
}

// 結算畫面的「榜上名稱」輸入框：改名 → 重送同一筆成績（API 依 run id 覆蓋）
function wireNameRow(inputId, btnId, onRank) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  const apply = () => {
    input.value = setName(input.value);
    if (!lastRunSnapshot) { btn.textContent = '已儲存 ✓'; setTimeout(() => { btn.textContent = '更新名稱'; }, 1500); return; }
    btn.textContent = '更新中…';
    postScore(lastRunSnapshot)
      .then(rank => { btn.textContent = '已更新 ✓'; onRank(rank); setTimeout(() => { btn.textContent = '更新名稱'; }, 1500); })
      .catch(() => { btn.textContent = '離線，沒更新到'; setTimeout(() => { btn.textContent = '更新名稱'; }, 2000); });
  };
  btn.addEventListener('click', apply);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
}
wireNameRow('winname', 'winnamebtn', showWinRank);
wireNameRow('losename', 'losenamebtn', showLoseRank);

// ---------- 生成 ----------
function spawnZombie(kind, row) {
  const def = ZOMBIE_TYPES[kind];
  const m = cloneMonster(def.model, def.height, def.tint || null);
  const x = 6.4 + Math.random() * 1.2;
  m.mesh.position.set(x, 0, rowZ(row));
  scene.add(m.mesh);
  const z = {
    kind, row, x, hp: def.hp, maxHp: def.hp, speed: def.speed * diff().speedMul,
    eatMul: def.eatMul || 1,
    mesh: m.mesh, inner: m.inner, mixer: m.mixer, actions: m.actions, current: null,
    eating: null, slowT: 0, dying: 0, dieDur: 1.0, chompT: 0,
  };
  setAction(z, 'walk');
  if (z.actions.walk) z.actions.walk.time = Math.random() * 2; // 錯開步伐
  zombies.push(z);
}

function setAction(z, name) {
  if (z.current === name || !z.actions[name]) return;
  const prev = z.actions[z.current];
  const next = z.actions[name];
  next.reset();
  if (name === 'death') {
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
  }
  next.fadeIn(0.15).play();
  if (prev) prev.fadeOut(0.15);
  z.current = name;
}

function pickZombieKind() {
  const D = diff();
  const progress = spawnCount / spawnTotal;
  // 加權抽籤：只抽「這關已登場」的怪物
  const pool = [['minion', 1]];
  pool.push(['rogue', D.rogueP + progress * 0.15]);
  if (progress > 0.3) pool.push(['warrior', D.warriorP + progress * 0.1]);
  if (level >= ZOMBIE_TYPES.mage.minLevel) pool.push(['mage', D.mageP]);
  if (level >= ZOMBIE_TYPES.knight.minLevel) pool.push(['knight', 0.12 + progress * 0.06]);
  if (level >= ZOMBIE_TYPES.barbarian.minLevel) pool.push(['barbarian', 0.12]);
  if (level >= ZOMBIE_TYPES.giant.minLevel && progress > 0.4) pool.push(['giant', 0.08]);
  const total = pool.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of pool) { r -= w; if (r <= 0) return k; }
  return 'minion';
}

function spawnSun(x, z, fromSky) {
  const mesh = makeSunMesh();
  const groundY = 0.35;
  if (fromSky) mesh.position.set(x, 8, z);
  else mesh.position.set(x, 0.9, z);
  scene.add(mesh);
  suns.push({ mesh, x, z, targetY: groundY, vy: fromSky ? -1.6 : 0.8, fromSky, life: 9, collected: false, ct: 0 });
}

function spawnProjectile(plant, S, targetX = null) {
  const x0 = colX(plant.col) + 0.35;
  let mesh;
  if (S.proj === 'arrow') {
    mesh = cloneStatic('arrow', { width: 0.42, faceX: true });
  } else if (S.proj === 'cannonball') {
    mesh = cloneStatic('cannonball', { width: 0.26 });
  } else if (S.proj === 'boulder') {
    mesh = cloneStatic('boulder', { width: 0.3 });
  } else {
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshLambertMaterial({
        color: S.proj === 'ice' ? 0x9fe8ff : 0xffaa33,
        emissive: S.proj === 'flame' ? 0xcc3300 : 0x000000,
        emissiveIntensity: 0.8,
      })
    );
    mesh.castShadow = true;
  }
  mesh.position.set(x0, 0.55, rowZ(plant.row));
  scene.add(mesh);
  peas.push({ row: plant.row, mesh, x: x0, startX: x0, targetX, spec: S });
}

// 濺射傷害（打到點周圍 3 排內、radius 距離內的怪）
function splashDamage(row, x, radius, dmg, exclude = null) {
  for (const z of zombies) {
    if (z !== exclude && z.dying === 0 && Math.abs(z.row - row) <= 1 && Math.abs(z.x - x) <= radius) {
      damageZombie(z, dmg);
    }
  }
}

function spawnExplosion(x, z, scale = 1) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.4 * scale, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xff8833, transparent: true, opacity: 0.9 })
  );
  mesh.position.set(x, 0.5, z);
  scene.add(mesh);
  effects.push({ mesh, t: 0, dur: 0.55, kind: 'boom' });
}

// ---------- 玩家操作 ----------
function screenToPointer(e) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
}

renderer.domElement.addEventListener('pointermove', (e) => {
  if (state !== 'playing' || (!selectedPlant && !shovelMode)) { hoverTile.visible = false; return; }
  screenToPointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(pickPlane)[0];
  if (!hit) { hoverTile.visible = false; return; }
  const c = Math.round(hit.point.x + 4), r = Math.round(hit.point.z + 2);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) { hoverTile.visible = false; return; }
  hoverTile.position.set(colX(c), 0.01, rowZ(r));
  hoverTile.material.color.set(shovelMode ? 0xff6666 : (grid[r][c] ? 0xff6666 : 0xffffff));
  hoverTile.visible = true;
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (state !== 'playing') return;
  screenToPointer(e);
  raycaster.setFromCamera(pointer, camera);

  // 1) 先檢查有沒有點到能量
  const sunMeshes = suns.filter(s => !s.collected).map(s => s.mesh);
  if (sunMeshes.length) {
    const hits = raycaster.intersectObjects(sunMeshes, true);
    if (hits.length) {
      let obj = hits[0].object;
      while (obj && !sunMeshes.includes(obj)) obj = obj.parent;
      const s = suns.find(x => x.mesh === obj);
      if (s) { s.collected = true; s.ct = 0; sfx.sun(); return; }
    }
  }

  // 2) 蓋塔 / 鏟除
  const hit = raycaster.intersectObject(pickPlane)[0];
  if (!hit) return;
  const c = Math.round(hit.point.x + 4), r = Math.round(hit.point.z + 2);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;

  if (shovelMode) {
    if (grid[r][c]) { removePlant(grid[r][c]); sfx.shovel(); shovelMode = false; refreshUI(); }
    return;
  }
  if (!selectedPlant) return;
  const def = PLANT_TYPES[selectedPlant];
  if (grid[r][c] || sun < def.cost || cooldowns[selectedPlant] > 0) return;

  placePlant(selectedPlant, r, c);
  sun -= def.cost;
  cooldowns[selectedPlant] = def.cooldown;
  selectedPlant = null;
  hoverTile.visible = false;
  sfx.plant();
  refreshUI();
});

function placePlant(type, r, c) {
  const def = PLANT_TYPES[type];
  const mesh = def.build();
  mesh.position.set(colX(c), 0, rowZ(r));
  scene.add(mesh);
  const plant = {
    type, row: r, col: c, hp: def.hp, mesh,
    timer: type === 'sunflower' ? 7 : (type === 'cherry' ? 1.2 : 0.8),
    animT: Math.random() * 10,
  };
  grid[r][c] = plant;
  plants.push(plant);
  return plant;
}

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  selectedPlant = null; shovelMode = false;
  hoverTile.visible = false;
  refreshUI();
});

function removePlant(plant) {
  grid[plant.row][plant.col] = null;
  scene.remove(plant.mesh);
  const i = plants.indexOf(plant);
  if (i >= 0) plants.splice(i, 1);
  for (const z of zombies) if (z.eating === plant) z.eating = null;
}

// ---------- 更新邏輯 ----------
function updateSpawning(dt) {
  if (spawnCount >= spawnTotal) return;
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    const D = diff();
    const remaining = spawnTotal - spawnCount;
    const finalWaveSize = Math.min(remaining, D.finalExtra + level);
    if (!finalWaveDone && remaining <= finalWaveSize) {
      showBanner('最後一波骷髏來襲！', 3000);
      sfx.wave();
      for (let i = 0; i < remaining; i++) {
        spawnZombie(pickZombieKind(), Math.floor(Math.random() * ROWS));
        spawnCount++;
      }
      finalWaveDone = true;
    } else {
      if (spawnCount === 0) { showBanner('骷髏大軍來了！'); sfx.wave(); }
      spawnZombie(pickZombieKind(), Math.floor(Math.random() * ROWS));
      spawnCount++;
      const progress = spawnCount / spawnTotal;
      const interval = Math.max(D.intMin, D.intMax - progress * (D.intMax - D.intMin) * 1.15 - (level - 1) * 0.4);
      spawnTimer = interval * (0.75 + Math.random() * 0.5);
    }
    ui.progressfill.style.width = `${(spawnCount / spawnTotal) * 100}%`;
  }
}

function updatePlants(dt) {
  for (const p of [...plants]) {
    p.animT += dt;

    if (p.type === 'sunflower') {
      // 水晶發光呼吸 + 生產能量
      const glow = 0.5 + Math.sin(p.animT * 2) * 0.3;
      p.mesh.userData.inner.traverse(o => {
        if (o.isMesh && o.material.emissive) o.material.emissive.setRGB(0.1 * glow, 0.2 * glow, 0.3 * glow);
      });
      p.timer -= dt;
      if (p.timer <= 0) {
        spawnSun(colX(p.col) + (Math.random() - 0.5) * 0.4, rowZ(p.row) + 0.2, false);
        p.timer = diff().produceEvery;
      }
    } else if (PLANT_TYPES[p.type].shoot) {
      const S = PLANT_TYPES[p.type].shoot;
      p.timer -= dt;
      if (p.timer <= 0) {
        const targets = zombies.filter(z => z.dying === 0 && z.row === p.row && z.x > colX(p.col) - 0.2 && z.x < 7.5);
        if (targets.length) {
          const targetX = S.arc ? Math.max(...targets.map(z => z.x)) : null;
          spawnProjectile(p, S, targetX);
          sfx[S.sound]();
          p.mesh.userData.inner.position.x = -0.07; // 後座力
          p.timer = S.interval;
        } else {
          p.timer = 0.15;
        }
      }
      p.mesh.userData.inner.position.x *= (1 - Math.min(1, dt * 10));
    } else if (p.type === 'wallnut') {
      // 石牆隨血量縮小變黑
      const ratio = Math.max(0.2, p.hp / PLANT_TYPES.wallnut.hp);
      const s = 0.75 + 0.25 * ratio;
      p.mesh.scale.set(s, s, s);
    } else if (p.type === 'cherry') {
      p.timer -= dt;
      const s = 1 + Math.sin(p.animT * 14) * 0.08 + (1.2 - Math.max(0, p.timer)) * 0.3;
      p.mesh.scale.set(s, s, s);
      if (p.timer <= 0) {
        sfx.boom();
        spawnExplosion(colX(p.col), rowZ(p.row));
        for (const z of zombies) {
          if (Math.abs(z.row - p.row) <= 1 && Math.abs(z.x - colX(p.col)) <= 1.5) {
            damageZombie(z, 1800);
          }
        }
        removePlant(p);
      }
    }

    if (p.hp <= 0) removePlant(p);
  }
}

function damageZombie(z, dmg) {
  if (z.dying > 0) return;
  z.hp -= dmg;
  if (z.hp <= 0) {
    z.dying = 0.001;
    addScore((z.maxHp / 10) * DIFF_MULT[diffKey]); // 擊殺得分
    if (z.actions.death) {
      setAction(z, 'death');
      z.dieDur = Math.min(z.actions.death.getClip().duration, 1.4);
    } else {
      z.dieDur = 0.9;
    }
    sfx.zombieDie();
  }
}

function updateZombies(dt) {
  for (const z of [...zombies]) {
    z.mixer.update(dt);

    if (z.dying > 0) {
      z.dying += dt;
      if (!z.actions.death) {
        z.mesh.rotation.z = Math.min(Math.PI / 2, z.dying * 3.2);
      }
      if (z.dying > z.dieDur) {
        scene.remove(z.mesh);
        zombies.splice(zombies.indexOf(z), 1);
      }
      continue;
    }

    if (z.slowT > 0) z.slowT -= dt;
    const speedMul = z.slowT > 0 ? 0.5 : 1;
    z.mixer.timeScale = speedMul;
    // 冰凍變色
    z.inner.traverse(o => {
      if ((o.isMesh || o.isSkinnedMesh) && o.material.emissive) {
        o.material.emissive.setHex(z.slowT > 0 ? 0x224488 : 0x000000);
      }
    });

    if (!z.eating) {
      for (const p of plants) {
        if (p.row === z.row && p.type !== 'cherry') {
          const dx = z.x - colX(p.col);
          if (dx > 0.05 && dx < 0.45) { z.eating = p; setAction(z, 'attack'); break; }
        }
      }
    }
    if (z.eating && (z.eating.hp <= 0 || grid[z.eating.row][z.eating.col] !== z.eating)) {
      z.eating = null;
      setAction(z, 'walk');
    }

    if (z.eating) {
      z.eating.hp -= diff().eatDps * z.eatMul * dt * speedMul;
      z.chompT -= dt;
      if (z.chompT <= 0) { sfx.chomp(); z.chompT = 0.6; }
      if (z.eating.hp <= 0) { removePlant(z.eating); z.eating = null; setAction(z, 'walk'); }
    } else {
      if (z.current !== 'walk') setAction(z, 'walk');
      z.x -= z.speed * speedMul * dt;
      z.mesh.position.x = z.x;
    }

    const mower = mowers[z.row];
    if (z.x < -4.55 && !mower.used && !mower.active) {
      mower.active = true;
      sfx.mower();
    }
    if (z.x < -5.4) {
      loseGame();
      return;
    }
  }
}

function updateMowers(dt) {
  for (const m of mowers) {
    if (!m.active) continue;
    m.x += 5.5 * dt;
    m.mesh.position.x = m.x;
    for (const z of zombies) {
      if (z.row === m.row && z.dying === 0 && Math.abs(z.x - m.x) < 0.4) {
        damageZombie(z, 99999);
      }
    }
    if (m.x > 8.5) { m.active = false; m.used = true; m.mesh.visible = false; }
  }
}

function removeProjectile(pea) {
  scene.remove(pea.mesh);
  const i = peas.indexOf(pea);
  if (i >= 0) peas.splice(i, 1);
}

function updatePeas(dt) {
  for (const pea of [...peas]) {
    const S = pea.spec;
    pea.x += S.speed * dt;
    pea.mesh.position.x = pea.x;

    if (pea.targetX != null) {
      // 拋物線彈道（投石機）：飛到目標點才爆，不做途中碰撞
      const span = Math.max(0.3, pea.targetX - pea.startX);
      const k = (pea.x - pea.startX) / span;
      pea.mesh.position.y = 0.55 + Math.sin(Math.min(1, k) * Math.PI) * 1.7;
      pea.mesh.rotation.z -= dt * 5;
      if (k >= 1) {
        sfx.boom();
        spawnExplosion(pea.targetX, rowZ(pea.row), 0.7);
        // 落點直擊 + 濺射
        for (const z of zombies) {
          if (z.row === pea.row && z.dying === 0 && Math.abs(z.x - pea.targetX) <= 0.5) {
            damageZombie(z, S.dmg);
          }
        }
        splashDamage(pea.row, pea.targetX, S.aoe.radius, S.aoe.dmg);
        removeProjectile(pea);
        continue;
      }
    } else {
      let hitZ = null;
      for (const z of zombies) {
        if (z.row === pea.row && z.dying === 0 && Math.abs(z.x - pea.x) < 0.28) { hitZ = z; break; }
      }
      if (hitZ) {
        damageZombie(hitZ, S.dmg);
        if (S.slow) hitZ.slowT = S.slow;
        if (S.aoe) {
          sfx.boom();
          spawnExplosion(hitZ.x, rowZ(pea.row), 0.6);
          splashDamage(pea.row, hitZ.x, S.aoe.radius, S.aoe.dmg, hitZ);
        } else {
          sfx.hit();
        }
        removeProjectile(pea);
        continue;
      }
    }
    if (pea.x > 8.5) removeProjectile(pea);
  }
}

const sunFlyTarget = new THREE.Vector3();
function updateSuns(dt) {
  skySunTimer -= dt;
  if (skySunTimer <= 0) {
    const D = diff();
    spawnSun(colX(Math.floor(Math.random() * COLS)), rowZ(Math.floor(Math.random() * ROWS)), true);
    skySunTimer = D.skySunMin + Math.random() * (D.skySunMax - D.skySunMin);
  }

  sunFlyTarget.set(-0.55, 0.5, 0.5).unproject(camera);

  for (const s of [...suns]) {
    const g = s.mesh;
    g.userData.core.rotation.y += dt * 1.5;
    g.userData.core.rotation.x += dt * 0.7;

    if (s.collected) {
      s.ct += dt;
      g.position.lerp(sunFlyTarget, Math.min(1, dt * 6));
      const sc = Math.max(0.15, 1 - s.ct * 1.8);
      g.scale.set(sc, sc, sc);
      if (s.ct > 0.55) {
        sun += 25;
        refreshUI();
        scene.remove(g);
        suns.splice(suns.indexOf(s), 1);
      }
      continue;
    }

    if (g.position.y > s.targetY) {
      g.position.y = Math.max(s.targetY, g.position.y + s.vy * dt);
      if (!s.fromSky) s.vy -= 2.2 * dt;
    } else {
      s.life -= dt;
      if (s.life < 2.5) {
        const blink = 0.6 + Math.abs(Math.sin(s.life * 8)) * 0.4;
        g.scale.set(blink, blink, blink);
      }
      if (s.life <= 0) {
        scene.remove(g);
        suns.splice(suns.indexOf(s), 1);
      }
    }
  }
}

function updateEffects(dt) {
  for (const e of [...effects]) {
    e.t += dt;
    const k = e.t / e.dur;
    e.mesh.scale.setScalar(1 + k * 4);
    e.mesh.material.opacity = 0.9 * (1 - k);
    if (k >= 1) {
      scene.remove(e.mesh);
      effects.splice(effects.indexOf(e), 1);
    }
  }
}

function updateCooldowns(dt) {
  let changed = false;
  for (const k of PLANT_ORDER) {
    if (cooldowns[k] > 0) {
      cooldowns[k] = Math.max(0, cooldowns[k] - dt);
      changed = true;
    }
  }
  if (changed) refreshUI();
}

function updateAmbience(dt) {
  groanTimer -= dt;
  if (groanTimer <= 0) {
    if (zombies.some(z => z.dying === 0)) sfx.groan();
    groanTimer = 4 + Math.random() * 5;
  }
}

// ---------- 除錯介面（console 測試用） ----------
window.__pvz = {
  get info() {
    return { state, sun, level, diff: diffKey, spawnCount, spawnTotal,
      zombies: zombies ? zombies.map(z => ({ kind: z.kind, row: z.row, x: +z.x.toFixed(2), hp: z.hp, dying: z.dying > 0, anim: z.current })) : [],
      plants: plants ? plants.map(p => ({ type: p.type, row: p.row, col: p.col, hp: Math.round(p.hp) })) : [] };
  },
  addSun(n = 500) { sun += n; refreshUI(); },
  plant(type, r, c) {
    if (state !== 'playing' || grid[r][c]) return false;
    placePlant(type, r, c);
    return true;
  },
  spawn(kind, row) { spawnZombie(kind, row); },
  setDiff(k) { diffKey = k; },
  startAt(n) { startLevel(n); },
  clips() { return Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, m.clips.map(c => c.name)])); },
  sizes() { return Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, m.size])); },
  measureZombies() { return zombies.map(z => ({ kind: z.kind, ...measure(z.mesh), scale: +z.inner.scale.x.toFixed(3) })); },
  rotatePlants(rad) { plants.forEach(p => { p.mesh.userData.inner.rotation.y += rad; }); renderer.render(scene, camera); },
  lookAt(x, z, dist = 2.5, h = 1.2) { camera.position.set(x, h, z + dist); camera.lookAt(x, 0.4, z); renderer.render(scene, camera); },
  resetCam() { camera.position.set(0.4, 8.6, 9.6); camera.lookAt(0.4, -0.4, -0.4); renderer.render(scene, camera); },
};

// ---------- 主迴圈 ----------
function tick(dt) {
  if (state !== 'playing') return;
  elapsed += dt;
  updateSpawning(dt);
  updatePlants(dt);
  updateZombies(dt);
  updateMowers(dt);
  updatePeas(dt);
  updateSuns(dt);
  updateEffects(dt);
  updateCooldowns(dt);
  updateAmbience(dt);

  if (spawnCount >= spawnTotal && zombies.length === 0 && state === 'playing') {
    winLevel();
  }
}

// 測試用：手動推進遊戲時間（rAF 被暫停時也能模擬）
window.__pvz.step = (seconds = 1, dt = 1 / 30) => {
  for (let t = 0; t < seconds; t += dt) tick(dt);
  renderer.render(scene, camera);
};

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  tick(dt);
  renderer.render(scene, camera);
}
loop();

// ---------- 啟動：載入模型 → 開放難度選擇 ----------
loadAssets((done, total) => {
  ui.loadstatus.textContent = `3D 模型載入中… ${done}/${total}`;
}).then(() => {
  buildScenery();
  ui.loadstatus.textContent = '選個難度開打：';
  ui.diffrow.classList.remove('hidden');
  updateContinueBtn();
}).catch(err => {
  console.error(err);
  ui.loadstatus.textContent = '模型載入失敗，請重新整理頁面（' + err.message + '）';
});
