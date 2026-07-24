/* Режим «Потоки даних»: частинки, що летять дугами між компонентами */
import * as THREE from 'three';
import { FLOWS } from './data.js';
import { scene, groups } from './scene.js';

export const flowGroup = new THREE.Group();
flowGroup.visible = false;
scene.add(flowGroup);

const dotTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

const dots = [];
for (const f of FLOWS) {
  for (let i = 0; i < f.n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dotTex, color: f.color, transparent: true, opacity: 0.95, depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    s.scale.setScalar(0.16);
    flowGroup.add(s);
    dots.push({ s, f, t: i / f.n });
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Vector3();

/* Точка на квадратичній кривій Безьє між поточними позиціями компонентів */
function flowPoint(f, t, out) {
  groups[f.from].getWorldPosition(_a);
  groups[f.to].getWorldPosition(_b);
  _m.lerpVectors(_a, _b, 0.5); _m.y += f.lift;
  const it = 1 - t;
  out.set(
    it * it * _a.x + 2 * it * t * _m.x + t * t * _b.x,
    it * it * _a.y + 2 * it * t * _m.y + t * t * _b.y,
    it * it * _a.z + 2 * it * t * _m.z + t * t * _b.z
  );
}

const _v = new THREE.Vector3();

export function updateFlows(dt) {
  if (!flowGroup.visible) return;
  for (const d of dots) {
    d.t += dt * d.f.speed;
    if (d.t > 1) d.t -= 1;
    flowPoint(d.f, d.t, _v);
    d.s.position.copy(_v);
    const fade = Math.sin(d.t * Math.PI);
    d.s.material.opacity = 0.25 + fade * 0.7;
    d.s.scale.setScalar(0.1 + fade * 0.1);
  }
}
