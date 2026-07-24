/* Three.js-сцена: рендерер, камера, світло, оточення та 3D-моделі компонентів */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COMPONENTS } from './data.js';

export const isMobile = Math.min(innerWidth, innerHeight) < 600;

/* ---------- рендерер / камера / контролери ---------- */
export const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
document.getElementById('scene').appendChild(renderer.domElement);

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020617);
scene.fog = new THREE.FogExp2(0x020617, 0.028);

export const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
export const HOME_CAM = new THREE.Vector3(7.2, 5.4, 8.6).multiplyScalar(isMobile ? 1.5 : 1);
export const HOME_TARGET = new THREE.Vector3(0, 0.6, 0);
camera.position.copy(HOME_CAM);

export const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3.5;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI * 0.52;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.55;
controls.target.copy(HOME_TARGET);

/* ---------- світло ---------- */
scene.add(new THREE.HemisphereLight(0x94b8ff, 0x1a2438, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 2.7);
key.position.set(6, 10, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = key.shadow.camera.bottom = -9;
key.shadow.camera.right = key.shadow.camera.top = 9;
key.shadow.bias = -0.0004;
scene.add(key);
const rim = new THREE.DirectionalLight(0x38bdf8, 0.9); rim.position.set(-7, 4, -6); scene.add(rim);
const warm = new THREE.PointLight(0xf59e0b, 14, 14); warm.position.set(-3.5, 2.5, 3); scene.add(warm);
const cool = new THREE.PointLight(0x2563eb, 20, 16); cool.position.set(4, 3, -4); scene.add(cool);

/* ---------- оточення: підлога, сітка, зорі ---------- */
{
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 256, 40, 256, 256, 256);
  grad.addColorStop(0, 'rgba(37,99,235,0.16)');
  grad.addColorStop(0.5, 'rgba(37,99,235,0.05)');
  grad.addColorStop(1, 'rgba(2,6,23,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(14, 64),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2; glow.position.y = -1.68; scene.add(glow);
}

const grid = new THREE.GridHelper(40, 60, 0x1d3a6e, 0x0c1830);
grid.position.y = -1.7;
grid.material.transparent = true; grid.material.opacity = 0.5;
scene.add(grid);

const shadowCatcher = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.ShadowMaterial({ opacity: 0.35 })
);
shadowCatcher.rotation.x = -Math.PI / 2; shadowCatcher.position.y = -1.69;
shadowCatcher.receiveShadow = true; scene.add(shadowCatcher);

{
  const n = 700, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 26 + Math.random() * 30, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3]     = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.6 - 2;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x64748b, size: 0.055, transparent: true, opacity: 0.75 })));
}

/* ---------- реєстри для циклу анімації ---------- */
export const world = new THREE.Group(); scene.add(world);
export const groups = {};     // id -> THREE.Group
export const spinners = [];   // групи лопатей вентиляторів
export const pulsers = [];    // { m, phase, speed, base, amp } — пульсуючі emissive
export const clickables = []; // меші для raycast

const mat = (opt) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.55, metalness: 0.35 }, opt));

function tagMeshes(group, id) {
  group.traverse(o => {
    if (o.isMesh) { o.userData.cid = id; o.castShadow = true; o.receiveShadow = true; clickables.push(o); }
  });
}

function makeFan(radius, color = 0x0f172a, bladeColor = 0x334155) {
  const fan = new THREE.Group();
  fan.add(new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.09, 10, 40), mat({ color, roughness: 0.7 })));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.32, radius * 0.32, radius * 0.16, 20), mat({ color: 0x1e293b }));
  hub.rotation.x = Math.PI / 2; fan.add(hub);
  const blades = new THREE.Group();
  const bladeGeo = new THREE.BoxGeometry(radius * 0.85, radius * 0.30, 0.018);
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(bladeGeo, mat({ color: bladeColor, roughness: 0.45, metalness: 0.2 }));
    b.position.x = radius * 0.52;
    b.rotation.x = 0.5;
    const holder = new THREE.Group();
    holder.add(b);
    holder.rotation.z = (i / 7) * Math.PI * 2;
    blades.add(holder);
  }
  fan.add(blades);
  spinners.push(blades);
  return fan;
}

function pcbTexture(base = '#101c36', trace = '#1d345f', w = 512, h = 448) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = trace; g.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    let x = Math.random() * w, y = Math.random() * h;
    g.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      const dir = Math.floor(Math.random() * 4);
      const len = 20 + Math.random() * 70;
      if (dir === 0) x += len; else if (dir === 1) x -= len; else if (dir === 2) y += len; else y -= len;
      g.lineTo(x, y);
    }
    g.stroke();
    g.fillStyle = trace;
    g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(148,163,184,0.5)';
  for (let i = 0; i < 160; i++) g.fillRect(Math.random() * w, Math.random() * h, 3, 5);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/* ---------- побудова компонентів ---------- */
function buildMotherboard() {
  const g = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.12, 4.5),
    ['x', 'x', 'y', 'y', 'z', 'z'].map((axis, i) =>
      i === 2 ? mat({ map: pcbTexture(), color: 0xffffff, roughness: 0.7, metalness: 0.15 })
              : mat({ color: 0x0b1530, roughness: 0.8 }))
  );
  g.add(board);
  const socket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 1.1), mat({ color: 0x1e293b }));
  socket.position.set(-0.55, 0.08, -0.75); g.add(socket);
  for (let i = 0; i < 4; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 2.0), mat({ color: i % 2 ? 0x1e293b : 0x263a5e }));
    slot.position.set(0.85 + i * 0.17, 0.09, -0.55); g.add(slot);
  }
  for (let i = 0; i < 2; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.1), mat({ color: 0x0f2547 }));
    slot.position.set(-0.7, 0.09, 0.95 + i * 0.5); g.add(slot);
  }
  const io = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 1.6), mat({ color: 0x334155, metalness: 0.7, roughness: 0.3 }));
  io.position.set(-2.3, 0.35, -0.9); g.add(io);
  for (let i = 0; i < 10; i++) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), mat({ color: 0x475569, metalness: 0.6 }));
    cap.position.set(-1.7 + Math.random() * 0.9, 0.13, -1.6 + Math.random() * 0.7); g.add(cap);
  }
  for (let i = 0; i < 4; i++) {
    const m = mat({ color: 0x0b1220, emissive: new THREE.Color([0x38bdf8, 0x34d399, 0xf59e0b, 0xa78bfa][i]), emissiveIntensity: 1.6 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.07), m);
    led.position.set(2.2, 0.09, 1.5 - i * 0.25); g.add(led);
    pulsers.push({ m, phase: i * 1.3, speed: 2.2, base: 1.2, amp: 1.0 });
  }
  const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 20), mat({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.25 }));
  bat.position.set(0.4, 0.09, 1.6); g.add(bat);
  // 24-pin ATX та 8-pin EPS роз'єми живлення
  const atx = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.62), mat({ color: 0x0f172a, roughness: 0.7 }));
  atx.position.set(2.42, 0.15, -0.2); g.add(atx);
  const eps = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.16), mat({ color: 0x0f172a, roughness: 0.7 }));
  eps.position.set(-1.6, 0.13, -2.0); g.add(eps);
  // SATA-порти
  for (let i = 0; i < 4; i++) {
    const sata = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.1), mat({ color: i % 2 ? 0x1e3a8a : 0x111827 }));
    sata.position.set(2.35, 0.1, 0.55 + i * 0.14); g.add(sata);
  }
  // основа слота M.2 (під SSD)
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 1.2), mat({ color: 0x1e293b }));
  m2.position.set(0.75, 0.07, 0.9); g.add(m2);
  // аудіоконденсатори
  for (let i = 0; i < 3; i++) {
    const ac = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 10), mat({ color: 0xca8a04, metalness: 0.7 }));
    ac.position.set(-2.05, 0.12, 1.35 + i * 0.16); g.add(ac);
  }
  // дрібні мікросхеми
  for (let i = 0; i < 8; i++) {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.1), mat({ color: 0x111827 }));
    chip.position.set(-0.4 + Math.random() * 2.2, 0.075, 1.2 + Math.random() * 0.8); g.add(chip);
  }
  return g;
}

function buildCpu() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.95), mat({ color: 0x14532d, roughness: 0.6 })));
  const ihsM = mat({ color: 0x9ca3af, metalness: 0.95, roughness: 0.25, emissive: 0x3b82f6, emissiveIntensity: 0.12 });
  const ihs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.8), ihsM);
  ihs.position.y = 0.06; g.add(ihs);
  pulsers.push({ m: ihsM, phase: 0, speed: 3.0, base: 0.15, amp: 0.22 });
  const die = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.42), mat({ color: 0x1d4ed8, metalness: 0.6, roughness: 0.3, emissive: 0x2563eb, emissiveIntensity: 0.5 }));
  die.position.y = 0.105; g.add(die);
  // SMD-конденсатори по кутах підкладки
  const smdM = mat({ color: 0x92400e, metalness: 0.4 });
  [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].forEach(([x, z]) => {
    for (let i = 0; i < 3; i++) {
      const smd = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.015, 0.02), smdM);
      smd.position.set(x, 0.033, z - 0.04 + i * 0.04); g.add(smd);
    }
  });
  return g;
}

function buildCooling() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.7), mat({ color: 0xd97706, metalness: 0.95, roughness: 0.3 }));
  g.add(base);
  const pipeM = mat({ color: 0xb45309, metalness: 0.95, roughness: 0.25 });
  for (let i = 0; i < 4; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24 + i * 0.16, 0.02, 0),
      new THREE.Vector3(-0.30 + i * 0.20, 0.35, 0.28),
      new THREE.Vector3(-0.27 + i * 0.18, 0.95, 0.18),
      new THREE.Vector3(-0.27 + i * 0.18, 1.35, 0.02)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.035, 10), pipeM));
  }
  const finM = mat({ color: 0x94a3b8, metalness: 0.85, roughness: 0.35 });
  for (let i = 0; i < 14; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.022, 0.85), finM);
    fin.position.set(0, 0.42 + i * 0.075, 0); g.add(fin);
  }
  const fan = makeFan(0.5);
  fan.position.set(0, 0.92, 0.55);
  g.add(fan);
  // декоративна верхня кришка з підсвіченим логотипом
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.9), mat({ color: 0x0f172a, metalness: 0.6, roughness: 0.4 }));
  cap.position.y = 1.5; g.add(cap);
  const logoM = mat({ color: 0x0b1220, emissive: 0x22d3ee, emissiveIntensity: 1.2 });
  const logo = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.015, 0.3), logoM);
  logo.position.y = 1.53; g.add(logo);
  pulsers.push({ m: logoM, phase: 1.7, speed: 1.6, base: 1.0, amp: 0.6 });
  return g;
}

function buildRam() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const stick = new THREE.Group();
    stick.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 1.95), mat({ color: 0x052e16, roughness: 0.6 })));
    const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.7, 1.9),
      mat({ color: i % 2 ? 0x0f766e : 0x115e59, metalness: 0.85, roughness: 0.3 }));
    spreader.position.y = 0.12; stick.add(spreader);
    const rgbM = mat({ color: 0x022c22, emissive: 0x34d399, emissiveIntensity: 1.4 });
    const rgb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.85), rgbM);
    rgb.position.y = 0.5; stick.add(rgb);
    pulsers.push({ m: rgbM, phase: i * 0.9, speed: 1.8, base: 1.1, amp: 0.7 });
    // золотий контактний гребінець
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.85), mat({ color: 0xca8a04, metalness: 1, roughness: 0.2 }));
    edge.position.y = -0.45; stick.add(edge);
    // чипи пам'яті, що виглядають з-під радіатора
    for (let j = 0; j < 4; j++) {
      const mem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.3), mat({ color: 0x111827 }));
      mem.position.set(0, -0.18, -0.68 + j * 0.45); stick.add(mem);
    }
    stick.position.set(i * 0.17, 0, 0);
    g.add(stick);
  }
  return g;
}

function buildGpu() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.95, 0.42), mat({ color: 0x111827, metalness: 0.6, roughness: 0.4 })));
  const backplate = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.9, 0.03), mat({ color: 0x1f2937, metalness: 0.85, roughness: 0.3 }));
  backplate.position.z = -0.23; g.add(backplate);
  const stripM = mat({ color: 0x0b1220, emissive: 0xf59e0b, emissiveIntensity: 1.3 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.06, 0.02), stripM);
  strip.position.set(0, 0.42, 0.22); g.add(strip);
  pulsers.push({ m: stripM, phase: 0.4, speed: 1.5, base: 1.0, amp: 0.7 });
  for (let i = 0; i < 2; i++) {
    const fan = makeFan(0.36, 0x0b1220, 0x374151);
    fan.position.set(-0.68 + i * 1.36, 0, 0.23);
    g.add(fan);
  }
  const edge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.06), mat({ color: 0xca8a04, metalness: 1, roughness: 0.2 }));
  edge.position.set(-0.4, -0.53, 0); g.add(edge);
  const pwr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.18), mat({ color: 0x0f172a }));
  pwr.position.set(0.9, 0.54, 0); g.add(pwr);
  // задня планка з відеовиходами
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.98, 0.44), mat({ color: 0x64748b, metalness: 0.9, roughness: 0.3 }));
  bracket.position.set(-1.48, 0, 0); g.add(bracket);
  for (let i = 0; i < 3; i++) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.22), mat({ color: 0x111827 }));
    port.position.set(-1.49, 0.28 - i * 0.28, 0.05); g.add(port);
  }
  // радіаторні ребра, помітні між вентиляторами
  const finM2 = mat({ color: 0x1f2937, metalness: 0.8, roughness: 0.4 });
  for (let i = 0; i < 9; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.8, 0.34), finM2);
    fin.position.set(-0.16 + i * 0.04, 0, 0.02); g.add(fin);
  }
  return g;
}

function buildPsu() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 1.5), mat({ color: 0x1f2937, metalness: 0.7, roughness: 0.35 })));
  const fan = makeFan(0.42, 0x111827, 0x4b5563);
  fan.rotation.x = -Math.PI / 2;
  fan.position.y = 0.52;
  g.add(fan);
  const grillM = mat({ color: 0x374151, metalness: 0.8 });
  for (let i = 0; i < 5; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 1.3), grillM);
    bar.position.set(-0.6 + i * 0.3, 0.53, 0); g.add(bar);
  }
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.55, 0.9), mat({ color: 0xf8fafc, roughness: 0.9, metalness: 0 }));
  label.position.set(0.86, 0, 0); g.add(label);
  const cableM = mat({ color: 0x0f172a, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.86, 0.2 - i * 0.18, 0.3),
      new THREE.Vector3(-1.25, 0.4 - i * 0.1, 0.55),
      new THREE.Vector3(-1.05, 0.75, 0.9),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.045, 8), cableM));
  }
  // модульні роз'єми на кабельній стінці
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    const sock = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.2), mat({ color: 0x111827 }));
    sock.position.set(-0.86, -0.28 + r * 0.2, -0.5 + c * 0.26); g.add(sock);
  }
  // гніздо 230 В та тумблер
  const acSock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.04), mat({ color: 0x030712 }));
  acSock.position.set(0.35, -0.25, -0.76); g.add(acSock);
  const sw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.04), mat({ color: 0xdc2626, roughness: 0.5 }));
  sw.position.set(0.02, -0.25, -0.76); g.add(sw);
  return g;
}

function buildSsd() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 1.1), mat({ color: 0x14532d, roughness: 0.55 })));
  const heat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.95),
    mat({ color: 0x7f1d1d, metalness: 0.75, roughness: 0.35, emissive: 0xef4444, emissiveIntensity: 0.18 }));
  heat.position.y = 0.045; g.add(heat);
  [0.32, 0.05, -0.25, -0.42].forEach(z => {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.14), mat({ color: 0x111827 }));
    chip.position.set(0, 0.02, z); g.add(chip);
  });
  const conn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.07), mat({ color: 0xca8a04, metalness: 1, roughness: 0.2 }));
  conn.position.set(0, 0, 0.57); g.add(conn);
  // біла наліпка на радіаторі
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.008, 0.5), mat({ color: 0xf8fafc, roughness: 0.9, metalness: 0 }));
  label.position.set(0, 0.079, -0.05); g.add(label);
  // гвинт кріплення
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), mat({ color: 0x94a3b8, metalness: 0.95, roughness: 0.3 }));
  screw.position.set(0, 0.02, -0.52); g.add(screw);
  return g;
}

function buildChipset() {
  const g = new THREE.Group();
  const sinkM = mat({ color: 0x312e81, metalness: 0.8, roughness: 0.3, emissive: 0x8b5cf6, emissiveIntensity: 0.25 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.65), sinkM));
  pulsers.push({ m: sinkM, phase: 2.1, speed: 1.4, base: 0.25, amp: 0.25 });
  for (let i = 0; i < 5; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.09), mat({ color: 0x4338ca, metalness: 0.85, roughness: 0.3 }));
    fin.position.set(0, 0.09, -0.24 + i * 0.12); g.add(fin);
  }
  return g;
}

function buildVrm() {
  const g = new THREE.Group();
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 1.5), mat({ color: 0x581c87, metalness: 0.8, roughness: 0.35 }));
  sink.position.set(0, 0.1, 0); g.add(sink);
  for (let i = 0; i < 6; i++) {
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.12), mat({ color: 0x6b21a8, metalness: 0.85 }));
    notch.position.set(0, 0.31, -0.6 + i * 0.24); g.add(notch);
  }
  for (let i = 0; i < 5; i++) {
    const choke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), mat({ color: 0x374151, metalness: 0.6 }));
    choke.position.set(0.3, 0.0, -0.5 + i * 0.25); g.add(choke);
  }
  return g;
}

const BUILDERS = {
  motherboard: buildMotherboard, cpu: buildCpu, cooling: buildCooling,
  ram: buildRam, gpu: buildGpu, psu: buildPsu,
  ssd: buildSsd, chipset: buildChipset, vrm: buildVrm
};

/* Позиції: a — зібрано, b — розібрано (exploded) */
export const POS = {
  motherboard: { a: [0, 0, 0],             b: [0, -0.6, 0] },
  cpu:         { a: [-0.55, 0.12, -0.75],  b: [-0.55, 1.7, -0.75] },
  cooling:     { a: [-0.55, 0.35, -0.75],  b: [-0.55, 3.4, -0.75] },
  ram:         { a: [0.85, 0.5, -0.55],    b: [1.9, 2.2, -1.3] },
  gpu:         { a: [-0.7, 0.62, 0.95],    b: [-1.1, 1.5, 3.1] },
  psu:         { a: [-3.6, -1.18, 1.3],    b: [-5.2, -0.9, 2.2] },
  ssd:         { a: [0.75, 0.1, 0.9],      b: [2.6, 1.1, 2.2] },
  chipset:     { a: [1.15, 0.12, 0.75],    b: [3.1, 0.9, 0.3] },
  vrm:         { a: [-1.75, 0.25, -0.75],  b: [-3.3, 1.5, -1.9] }
};

for (const c of COMPONENTS) {
  const g = BUILDERS[c.id]();
  g.position.fromArray(POS[c.id].a);
  tagMeshes(g, c.id);
  groups[c.id] = g;
  world.add(g);
}
