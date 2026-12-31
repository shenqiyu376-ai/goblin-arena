import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import * as SkeletonUtils from './vendor/SkeletonUtils.js';

const ARENA_R = 8.4;
const UP = new THREE.Vector3(0, 1, 0);
const loader = new GLTFLoader();

const app = document.getElementById('app');
const overlay = document.getElementById('overlay');
const loadingEl = document.getElementById('loading');
const startBtn = document.getElementById('startBtn');
const hpText = document.getElementById('hpText');
const hpBar = document.getElementById('hpBar');
const waveText = document.getElementById('waveText');
const killText = document.getElementById('killText');
const banner = document.getElementById('banner');
const damageFlash = document.getElementById('damageFlash');
const stickZone = document.getElementById('stickZone');
const stickKnob = document.getElementById('stickKnob');
const attackBtn = document.getElementById('attackBtn');

// ---------------------------------------------------------------------------
// 设备与性能档位：手机（含荣耀 MagicOS / Android WebView）自动降载
// ---------------------------------------------------------------------------
const IS_TOUCH = location.search.includes('mobile')
  || matchMedia('(pointer: coarse)').matches
  || navigator.maxTouchPoints > 0
  || 'ontouchstart' in window;
const LOW_END = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
  || (navigator.deviceMemory && navigator.deviceMemory <= 4);
const PERF = {
  pixelRatio: IS_TOUCH ? Math.min(devicePixelRatio || 1, LOW_END ? 1.25 : 1.6) : Math.min(devicePixelRatio || 1, 2),
  shadows: !(IS_TOUCH && LOW_END),
  shadowSize: IS_TOUCH ? 1024 : 2048,
  torches: IS_TOUCH ? (LOW_END ? 3 : 4) : 8,
  antialias: !(IS_TOUCH && LOW_END),
};
if (IS_TOUCH) document.body.classList.add('touch');

const renderer = new THREE.WebGLRenderer({ antialias: PERF.antialias, powerPreference: 'high-performance' });
renderer.setPixelRatio(PERF.pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = PERF.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.20;
app.insertBefore(renderer.domElement, app.firstChild);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080a10);
scene.fog = new THREE.FogExp2(0x080a10, 0.026);

// 程序化轻量 IBL：无需外部 HDR，让 PBR 皮肤/氧化黄铜/角质在高光下有真实环境反射
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x262b34);
  const panels = [
    [0xfff0d8, 3.6, [-4, 5, 3], [6, 5]],
    [0x9ab8e0, 1.9, [5, 3, -2], [5, 5]],
    [0xffb878, 1.3, [0, 1.5, -5], [8, 3]],
  ];
  for (const [hex, gain, pos, scale] of panels) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(gain),
        side: THREE.DoubleSide,
      })
    );
    m.position.set(...pos);
    m.scale.set(scale[0], scale[1], 1);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  }
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.48;
  pmrem.dispose();
}

const isPortrait = () => innerHeight > innerWidth * 1.05;
const cameraOffset = () => isPortrait() ? new THREE.Vector3(0, 7.2, 10.0) : new THREE.Vector3(0, 6.2, 9.0);
const camera = new THREE.PerspectiveCamera(isPortrait() ? 56 : 52, innerWidth / innerHeight, 0.1, 100);
camera.position.copy(cameraOffset());
camera.lookAt(0, 0.9, -0.8);

// ---------------------------------------------------------------------------
// 场景：暗石竞技场、刻纹、石柱火盆
// ---------------------------------------------------------------------------
const stone = new THREE.MeshStandardMaterial({ color: 0x3a3d47, roughness: 0.86, metalness: 0.06 });
const stoneDark = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.92, metalness: 0.04 });
const brass = new THREE.MeshStandardMaterial({ color: 0x8f6b34, roughness: 0.38, metalness: 0.85 });

const floor = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.6, 0.5, 64), stone);
floor.position.y = -0.25;
floor.receiveShadow = true;
scene.add(floor);

for (const r of [3.2, 6.0, 8.7]) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.035, r + 0.035, 96), brass);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.008;
  scene.add(ring);
}

const TORCH_BASE = IS_TOUCH ? 26 : 18;
const torches = [];
for (let i = 0; i < PERF.torches; i++) {
  const a = (i / PERF.torches) * Math.PI * 2 + Math.PI / 8;
  const x = Math.cos(a) * 9.0, z = Math.sin(a) * 9.0;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 1.75, 10), stoneDark);
  pillar.position.set(x, 0.875, z);
  pillar.castShadow = PERF.shadows;
  pillar.receiveShadow = true;
  scene.add(pillar);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.22, 10), brass);
  bowl.position.set(x, 1.82, z);
  scene.add(bowl);

  const flame = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.16, 1),
    new THREE.MeshBasicMaterial({ color: 0xff9a3c })
  );
  flame.position.set(x, 2.02, z);
  scene.add(flame);

  const light = new THREE.PointLight(0xff9b48, TORCH_BASE, 12, 2);
  light.position.set(x, 2.15, z);
  scene.add(light);
  torches.push({ flame, light, phase: i * 0.9 });
}

scene.add(new THREE.HemisphereLight(0x8fa2c4, 0x2a221c, 1.65));
const sun = new THREE.DirectionalLight(0xffe3bd, 2.6);
sun.position.set(-6, 12, 7);
sun.castShadow = PERF.shadows;
sun.shadow.mapSize.set(PERF.shadowSize, PERF.shadowSize);
sun.shadow.camera.left = -12;
sun.shadow.camera.right = 12;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -12;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 32;
sun.shadow.bias = -0.0005;
scene.add(sun);

// ---------------------------------------------------------------------------
// 素材加载
// ---------------------------------------------------------------------------
async function loadAssets() {
  const [goblin, sword] = await Promise.all([
    loader.loadAsync('./assets/goblin_male_rigged.glb'),
    loader.loadAsync('./assets/iron_sword.glb'),
  ]);
  return { goblin, sword };
}

let assets = null;

// 通用头顶血条
function makeHealthBar(width = 0.72) {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.04, 0.105),
    new THREE.MeshBasicMaterial({ color: 0x120d0c, transparent: true, opacity: 0.85, depthTest: false })
  );
  const fg = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 0.07),
    new THREE.MeshBasicMaterial({ color: 0xd94b3a, depthTest: false })
  );
  fg.position.z = 0.002;
  g.add(bg, fg);
  g.renderOrder = 10;
  g.userData = { fg, width };
  g.visible = false;
  return g;
}

function setHealthBar(g, ratio) {
  const { fg, width } = g.userData;
  const r = Math.max(0, Math.min(1, ratio));
  fg.scale.x = Math.max(0.001, r);
  fg.position.x = -width * (1 - r) / 2;
}

const ringPlayerMat = new THREE.MeshBasicMaterial({ color: 0xe6bd6b, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
const ringEnemyMat = new THREE.MeshBasicMaterial({ color: 0xd34834, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
const ringGeo = new THREE.RingGeometry(0.34, 0.42, 32);
ringGeo.rotateX(-Math.PI / 2);

// 创建 fighter：克隆独立骨架 + 把铁剑挂到 Hand.R 骨骼
function createFighter(isPlayer, position) {
  const rigRoot = new THREE.Group();
  rigRoot.position.copy(position);
  scene.add(rigRoot);

  const model = SkeletonUtils.clone(assets.goblin.scene);
  model.rotation.y = Math.PI; // 模型原始朝 +Z，转成朝 -Z（与相机前方一致）
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = PERF.shadows;
      o.receiveShadow = true;
      if (o.material) {
        o.material = o.material.clone();
        o.material.userData.baseEmissive = o.material.emissive ? o.material.emissive.clone() : null;
      }
    }
  });
  rigRoot.add(model);
  rigRoot.updateMatrixWorld(true);

  // 铁剑挂在右手骨骼：剑柄落在掌心，剑尖朝前略上
  const hand = model.getObjectByName('HandR') || model.getObjectByName('Hand.R');
  const sword = assets.sword.scene.clone(true);
  sword.scale.setScalar(0.82);
  if (hand) {
    const handPos = new THREE.Vector3();
    hand.getWorldPosition(handPos);
    const dir = new THREE.Vector3(0.14, 0.10, -0.98).normalize();
    sword.position.copy(handPos).addScaledVector(dir, 0.11);
    sword.quaternion.setFromUnitVectors(UP, dir);
    sword.traverse((o) => { if (o.isMesh) o.castShadow = PERF.shadows; });
    scene.add(sword);
    sword.updateMatrixWorld(true);
    hand.attach(sword); // 保持世界变换并成为手部骨骼子节点
  }

  const ring = new THREE.Mesh(ringGeo, isPlayer ? ringPlayerMat : ringEnemyMat);
  ring.position.y = 0.025;
  rigRoot.add(ring);

  const hpBar = makeHealthBar(isPlayer ? 0.9 : 0.7);
  hpBar.position.y = 1.56;
  rigRoot.add(hpBar);

  const mixer = new THREE.AnimationMixer(model);
  const anims = {};
  for (const name of ['Idle', 'Walk', 'Slash']) {
    const clip = THREE.AnimationClip.findByName(assets.goblin.animations, name);
    if (clip) anims[name] = mixer.clipAction(clip);
  }

  // 挥击弧光（仅玩家）
  let slashArc = null;
  if (isPlayer) {
    const arcGeo = new THREE.RingGeometry(0.85, 2.3, 30, 1, Math.PI * 0.08, Math.PI * 0.84);
    arcGeo.rotateX(-Math.PI / 2);
    slashArc = new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({
      color: 0xff8b2e, transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    }));
    slashArc.position.y = 0.09;
    rigRoot.add(slashArc);
  }

  return {
    isPlayer, rigRoot, model, mixer, actions: anims, hpBar, slashArc,
    current: null, loopMode: true,
    hp: isPlayer ? 100 : 45, maxHp: isPlayer ? 100 : 45,
    speed: isPlayer ? 3.5 : 1.65,
    attackCd: 0, attackTimer: -1, attackDuration: 0.75, hitSet: new Set(),
    invuln: 0, flash: 0, dying: 0, windup: -1, knock: new THREE.Vector3(),
    facing: 0,
  };
}

function playAction(f, name, fade = 0.16, timeScale = 1, loop = true) {
  const a = f.actions[name];
  if (!a) return;
  if (f.current === a && f.loopMode === loop && Math.abs(a.timeScale - timeScale) < 1e-4) return;
  const prev = f.current;
  a.reset();
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
  a.clampWhenFinished = !loop;
  a.timeScale = timeScale;
  a.enabled = true;
  a.setEffectiveWeight(1);
  a.play();
  if (prev && prev !== a) prev.crossFadeTo(a, fade, false);
  f.current = a;
  f.loopMode = loop;
}

function flashFighter(f, hex = 0x883322, time = 0.14) {
  f.flash = time;
  f.model.traverse((o) => {
    if (o.isMesh && o.material && o.material.emissive) {
      o.material.emissive.setHex(hex);
    }
  });
}

function clearFlash(f) {
  f.model.traverse((o) => {
    if (o.isMesh && o.material && o.material.emissive && o.material.userData.baseEmissive) {
      o.material.emissive.copy(o.material.userData.baseEmissive);
    }
  });
}

// ---------------------------------------------------------------------------
// 特效（命中火花）
// ---------------------------------------------------------------------------
const sparkGeo = new THREE.IcosahedronGeometry(0.045, 0);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
const sparks = [];

function emitSparks(pos, count = 9) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat);
    m.position.copy(pos).add(new THREE.Vector3(0, 0.8 + Math.random() * 0.3, 0));
    scene.add(m);
    sparks.push({
      mesh: m, life: 0.42,
      vel: new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 2.8, (Math.random() - 0.5) * 4),
    });
  }
}

// ---------------------------------------------------------------------------
// 游戏状态
// ---------------------------------------------------------------------------
const keys = new Set();
let player = null;
let enemies = [];
let running = false;
let wave = 1;
let kills = 0;
let waveDelay = -1;
let bannerTimer = 0;
let flashScreen = 0;
const demoMode = location.search.includes('demo');

function showBanner(text, duration = 1.6) {
  banner.textContent = text;
  banner.style.opacity = '1';
  bannerTimer = duration;
}

function resetGame() {
  if (player) {
    scene.remove(player.rigRoot);
    player.model.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });
  }
  for (const e of enemies) {
    scene.remove(e.rigRoot);
    e.model.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });
  }
  enemies = [];
  for (const s of sparks) scene.remove(s.mesh);
  sparks.length = 0;

  player = createFighter(true, new THREE.Vector3(0, 0, 2.4));
  playAction(player, 'Idle', 0.01);
  wave = 1;
  kills = 0;
  waveDelay = -1;
  spawnWave();
  updateHud();
  showBanner('第 1 波 · 迎战', 1.8);
  running = true;
  document.body.classList.add('playing');
  overlay.classList.add('hidden');
}

function spawnWave() {
  const count = 2 + wave;
  const speedBoost = Math.min(0.9, (wave - 1) * 0.11);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + wave * 0.4;
    const r = 6.2 + Math.random() * 1.6;
    const e = createFighter(false, new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    e.speed = 1.55 + speedBoost;
    e.hp = e.maxHp = 45 + (wave - 1) * 8;
    e.hpBar.visible = true;
    setHealthBar(e.hpBar, 1);
    playAction(e, 'Idle', 0.01);
    enemies.push(e);
  }
}

function updateHud() {
  hpText.textContent = `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`;
  hpBar.style.width = `${Math.max(0, player.hp / player.maxHp * 100)}%`;
  waveText.textContent = wave;
  killText.textContent = kills;
}

function startAttack(f, duration = 0.75, timeScale = 2.0) {
  f.attackTimer = 0;
  f.attackDuration = duration;
  f.hitSet.clear();
  playAction(f, 'Slash', 0.08, timeScale, false);
}

function damageEnemy(e, amount, fromPos) {
  if (e.dying > 0) return;
  e.hp -= amount;
  flashFighter(e, 0x992211, 0.14);
  emitSparks(e.rigRoot.position);
  setHealthBar(e.hpBar, e.hp / e.maxHp);
  const push = e.rigRoot.position.clone().sub(fromPos).setY(0).normalize().multiplyScalar(2.4);
  e.knock.add(push);
  if (e.hp <= 0) {
    e.dying = 0.001;
    e.hpBar.visible = false;
    kills++;
    updateHud();
  }
}

function damagePlayer(amount) {
  if (player.invuln > 0 || !running) return;
  player.hp -= amount;
  player.invuln = 0.55;
  flashFighter(player, 0xaa2211, 0.16);
  flashScreen = 0.32;
  damageFlash.style.opacity = '1';
  updateHud();
  if (player.hp <= 0) {
    running = false;
    document.body.classList.remove('playing');
    banner.textContent = '你倒下了';
    banner.style.opacity = '1';
    document.querySelector('.card h1').textContent = '战斗结束';
    document.getElementById('loading').textContent = `坚持到第 ${wave} 波 · 击杀 ${kills} 只哥布林`;
    startBtn.textContent = '再战一场';
    startBtn.style.display = 'inline-block';
    setTimeout(() => overlay.classList.remove('hidden'), 900);
  }
}

function faceTowards(f, dx, dz, dt, turnSpeed = 12) {
  const target = Math.atan2(-dx, -dz);
  let diff = target - f.facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  f.facing += diff * Math.min(1, dt * turnSpeed);
  f.rigRoot.rotation.y = f.facing;
}

function forwardOf(f) {
  return new THREE.Vector3(-Math.sin(f.facing), 0, -Math.cos(f.facing));
}

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  for (const tc of torches) {
    const flicker = 0.85 + 0.18 * Math.sin(t * 9 + tc.phase) + 0.08 * Math.sin(t * 23 + tc.phase);
    tc.light.intensity = TORCH_BASE * flicker;
    tc.flame.scale.setScalar(0.9 + 0.16 * flicker);
  }

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) banner.style.opacity = '0';
  }
  if (flashScreen > 0) {
    flashScreen -= dt;
    if (flashScreen <= 0) damageFlash.style.opacity = '0';
  }

  if (running && player) {
    player.mixer.update(dt);
    if (player.invuln > 0) player.invuln -= dt;
    if (player.attackCd > 0) player.attackCd -= dt;
    if (player.flash > 0) { player.flash -= dt; if (player.flash <= 0) clearFlash(player); }

    // 键盘 + 触屏摇杆合并输入（相机固定在 +Z 侧看向 -Z：W=-Z, D=+X）
    let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
           - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
           + touchInput.mx;
    let mz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
           - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
           + touchInput.mz;

    // 演示模式：自动追击最近敌人并挥剑（?demo=1）
    let demoTarget = null, demoDist = 99;
    if (demoMode) {
      for (const e of enemies) {
        if (e.dying > 0) continue;
        const d = e.rigRoot.position.distanceTo(player.rigRoot.position);
        if (d < demoDist) { demoDist = d; demoTarget = e; }
      }
      if (demoTarget) {
        const dx = demoTarget.rigRoot.position.x - player.rigRoot.position.x;
        const dz = demoTarget.rigRoot.position.z - player.rigRoot.position.z;
        if (demoDist > 1.65) { mx = dx; mz = dz; }
      }
    }
    if (demoMode && demoTarget && demoDist < 1.95 && player.attackTimer < 0 && player.attackCd <= 0) {
      startAttack(player);
      player.attackCd = 0.62;
    }
    const rawLen = Math.hypot(mx, mz);
    if (rawLen > 1) { mx /= rawLen; mz /= rawLen; }
    const moving = rawLen > 0.08;
    const attacking = player.attackTimer >= 0;
    if (IS_TOUCH) attackBtn.classList.toggle('cooling', player.attackCd > 0.05);

    if (moving) {
      // 攻击时减速但仍可微调站位；摇杆推动幅度直接决定移动速度
      const spd = player.speed * (attacking ? 0.35 : 1);
      player.rigRoot.position.x += mx * spd * dt;
      player.rigRoot.position.z += mz * spd * dt;
      if (player.rigRoot.position.length() > ARENA_R) player.rigRoot.position.setLength(ARENA_R);
      faceTowards(player, mx, mz, dt, attacking ? 4 : 14);
    }

    if (attacking) {
      player.attackTimer += dt;
      const p = player.attackTimer / player.attackDuration;
      if (player.slashArc) player.slashArc.material.opacity = Math.max(0, 0.68 * Math.sin(Math.min(1, p) * Math.PI));
      // 劈砍判定窗口
      if (p >= 0.22 && p <= 0.58) {
        const fwd = forwardOf(player);
        for (const e of enemies) {
          if (e.dying > 0 || player.hitSet.has(e)) continue;
          const to = e.rigRoot.position.clone().sub(player.rigRoot.position).setY(0);
          const dist = to.length();
          if (dist > 2.35) continue;
          if (dist > 0.01 && fwd.dot(to.normalize()) < 0.22) continue;
          player.hitSet.add(e);
          damageEnemy(e, 34, player.rigRoot.position);
        }
      }
      if (player.attackTimer >= player.attackDuration) {
        player.attackTimer = -1;
        if (player.slashArc) player.slashArc.material.opacity = 0;
      }
    } else if (moving) {
      playAction(player, 'Walk', 0.14, 1.25, true);
    } else {
      playAction(player, 'Idle', 0.18, 1, true);
    }

    // 敌人 AI
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.mixer.update(dt);
      if (e.attackCd > 0) e.attackCd -= dt;
      if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) clearFlash(e); }

      if (e.dying > 0) {
        e.dying += dt;
        e.model.rotation.x = -Math.PI * 0.48 * Math.min(1, e.dying / 0.55);
        e.model.position.y = -0.14 * Math.min(1, e.dying / 0.6);
        if (e.dying > 0.95) {
          scene.remove(e.rigRoot);
          e.model.traverse((o) => { if (o.isMesh && o.material) o.material.dispose(); });
          enemies.splice(i, 1);
        }
        continue;
      }

      // 击退衰减
      if (e.knock.lengthSq() > 0.0001) {
        e.rigRoot.position.addScaledVector(e.knock, dt);
        e.knock.multiplyScalar(Math.max(0, 1 - dt * 9));
        if (e.rigRoot.position.length() > ARENA_R) e.rigRoot.position.setLength(ARENA_R);
      }

      const toPlayer = player.rigRoot.position.clone().sub(e.rigRoot.position).setY(0);
      const dist = toPlayer.length();
      faceTowards(e, toPlayer.x, toPlayer.z, dt, 7);

      if (e.attackTimer >= 0) {
        e.attackTimer += dt;
        const p = e.attackTimer / e.attackDuration;
        if (p >= 0.28 && !e.hitSet.has('hit') && dist < 1.95) {
          e.hitSet.add('hit');
          damagePlayer(10);
        }
        if (e.attackTimer >= e.attackDuration) {
          e.attackTimer = -1;
          e.attackCd = Math.max(0.85, 1.55 - wave * 0.06);
        }
      } else if (dist > 1.35) {
        const dir = toPlayer.normalize();
        e.rigRoot.position.addScaledVector(dir, e.speed * dt);
        if (e.rigRoot.position.length() > ARENA_R) e.rigRoot.position.setLength(ARENA_R);
        playAction(e, 'Walk', 0.16, 1.15, true);
      } else if (e.attackCd <= 0) {
        startAttack(e, 0.85, 1.85);
      } else {
        playAction(e, 'Idle', 0.18, 1, true);
      }

      // 血条朝向相机
      e.hpBar.quaternion.copy(camera.quaternion);
    }

    player.hpBar.quaternion.copy(camera.quaternion);

    // 波次推进
    if (enemies.length === 0 && waveDelay < 0) waveDelay = 1.6;
    if (waveDelay > 0) {
      waveDelay -= dt;
      if (waveDelay <= 0) {
        wave++;
        spawnWave();
        showBanner(`第 ${wave} 波 · 敌群来袭`, 1.6);
        waveDelay = -1;
        updateHud();
      }
    }
  }

  // 特效更新
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    s.vel.y -= 9.5 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.scale.setScalar(Math.max(0.001, s.life / 0.42));
    if (s.life <= 0) {
      scene.remove(s.mesh);
      sparks.splice(i, 1);
    }
  }

  // 相机平滑跟随玩家（竖屏拉远，留出更宽的视野看清四周敌人）
  if (player) {
    const target = player.rigRoot.position.clone().add(cameraOffset());
    camera.position.lerp(target, Math.min(1, dt * 4.5));
    camera.lookAt(player.rigRoot.position.x, 0.95, player.rigRoot.position.z - (isPortrait() ? 0.6 : 1.0));
  }

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------------
// 输入与启动（键盘 / 鼠标 / 触屏摇杆 + 挥剑键）
// ---------------------------------------------------------------------------
function tryAttack() {
  if (running && player && player.attackCd <= 0 && player.attackTimer < 0) {
    startAttack(player);
    player.attackCd = 0.62;
  }
}

addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' || e.code === 'KeyJ') tryAttack();
});
addEventListener('keyup', (e) => keys.delete(e.code));
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0) tryAttack();
});

// 触屏虚拟摇杆与攻击键：Pointer Events 支持多点触控，拇指移动与挥剑互不影响
const touchInput = { mx: 0, mz: 0, stickPointer: null, attackPointer: null };

function resetStick() {
  touchInput.stickPointer = null;
  touchInput.mx = 0;
  touchInput.mz = 0;
  stickKnob.style.transform = 'translate(0px, 0px)';
  stickZone.classList.remove('active');
}

function updateStick(e) {
  const rect = stickZone.querySelector('#stickBase').getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.36;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
  stickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  const nx = dx / maxR, ny = dy / maxR;
  const mag = Math.hypot(nx, ny);
  const dead = 0.12;
  if (mag < dead) { touchInput.mx = 0; touchInput.mz = 0; }
  else {
    const s = (mag - dead) / (1 - dead) / mag;
    touchInput.mx = nx * s;
    touchInput.mz = ny * s; // 屏幕下 = 游戏 +Z（后退）
  }
}

stickZone.addEventListener('pointerdown', (e) => {
  if (touchInput.stickPointer !== null) return;
  e.preventDefault();
  touchInput.stickPointer = e.pointerId;
  try { stickZone.setPointerCapture(e.pointerId); } catch (_) {}
  stickZone.classList.add('active');
  updateStick(e);
});
stickZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== touchInput.stickPointer) return;
  e.preventDefault();
  updateStick(e);
});
stickZone.addEventListener('pointerup', (e) => {
  if (e.pointerId === touchInput.stickPointer) resetStick();
});
stickZone.addEventListener('pointercancel', (e) => {
  if (e.pointerId === touchInput.stickPointer) resetStick();
});
stickZone.addEventListener('lostpointercapture', (e) => {
  if (e.pointerId === touchInput.stickPointer) resetStick();
});

attackBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  touchInput.attackPointer = e.pointerId;
  try { attackBtn.setPointerCapture(e.pointerId); } catch (_) {}
  attackBtn.classList.add('pressed');
  tryAttack();
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  attackBtn.addEventListener(ev, (e) => {
    if (e.pointerId === touchInput.attackPointer) {
      touchInput.attackPointer = null;
      attackBtn.classList.remove('pressed');
    }
  });
}

// 屏蔽移动端下拉刷新、双击缩放与长按菜单
document.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

function tryFullscreen() {
  if (!IS_TOUCH) return;
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
}
startBtn.addEventListener('click', () => { tryFullscreen(); resetGame(); });

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = isPortrait() ? 56 : 52;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', onResize);
addEventListener('orientationchange', () => setTimeout(onResize, 120));
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);

loadAssets().then((a) => {
  assets = a;
  loadingEl.textContent = IS_TOUCH
    ? '模型就绪 · 左下摇杆移动 · 右下「挥剑」攻击'
    : '模型与动画已就绪 · 22 骨骼 / 3 段动作 / 铁剑挂接完成';
  startBtn.style.display = 'inline-block';
  // 预放一个展示姿态用于开始画面背景
  player = createFighter(true, new THREE.Vector3(0, 0, 0.6));
  playAction(player, 'Idle', 0.01);
  player.hpBar.visible = false;
  running = false;
  if (location.search.includes('autoplay')) resetGame();
}).catch((err) => {
  console.error(err);
  loadingEl.textContent = '模型加载失败：' + err.message;
});

tick();
