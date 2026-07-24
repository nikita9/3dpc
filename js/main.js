/* Точка входу: цикл анімації та обробка розміру вікна */
import * as THREE from 'three';
import { COMPONENTS } from './data.js';
import { state } from './state.js';
import { renderer, scene, camera, controls, groups, spinners, pulsers, POS } from './scene.js';
import { updateFlows } from './flows.js';
import { updateLabels } from './ui.js';

const clock = new THREE.Clock();
const highlightScale = {};
COMPONENTS.forEach(c => highlightScale[c.id] = 1);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // складання / розбирання
  state.explodeT += (state.explodeTarget - state.explodeT) * Math.min(1, dt * 5);
  const e = state.explodeT;
  const eased = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
  for (const c of COMPONENTS) {
    const p = POS[c.id];
    groups[c.id].position.set(
      p.a[0] + (p.b[0] - p.a[0]) * eased,
      p.a[1] + (p.b[1] - p.a[1]) * eased,
      p.a[2] + (p.b[2] - p.a[2]) * eased
    );
  }

  // вентилятори та пульсації підсвітки
  for (const s of spinners) s.rotation.z += dt * 9;
  for (const p of pulsers) p.m.emissiveIntensity = p.base + Math.sin(t * p.speed + p.phase) * p.amp * 0.5 + p.amp * 0.5;

  // масштаб-підсвітка вибраного / наведеного
  for (const c of COMPONENTS) {
    const want = (c.id === state.selectedId) ? 1.06 : (c.id === state.hoverId ? 1.03 : 1);
    highlightScale[c.id] += (want - highlightScale[c.id]) * Math.min(1, dt * 8);
    groups[c.id].scale.setScalar(highlightScale[c.id]);
  }

  // політ камери до цілі
  if (state.focusAnim) {
    const fa = state.focusAnim;
    fa.t += dt * 1.6;
    const k = fa.t >= 1 ? 1 : 1 - Math.pow(1 - fa.t, 3);
    controls.target.lerpVectors(fa.fromT, fa.toT, k);
    camera.position.lerpVectors(fa.fromC, fa.toC, k);
    if (fa.t >= 1) state.focusAnim = null;
  }
  controls.update();

  updateFlows(dt);
  updateLabels();

  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* стартова анімація: сцена «збирається» з розібраного стану */
setTimeout(() => document.getElementById('loader').classList.add('done'), 400);
