/* Увесь DOM-інтерфейс: док, панель компонента, режими, екскурсія, тест,
   слайдер складання, мітки, взаємодія зі сценою (raycast) */
import * as THREE from 'three';
import { ICONS, COMPONENTS, byId, TOUR, QUIZ } from './data.js';
import { state } from './state.js';
import { camera, controls, groups, clickables, renderer, HOME_CAM, HOME_TARGET } from './scene.js';
import { flowGroup } from './flows.js';

const panel = document.getElementById('panel');
const intro = document.getElementById('intro');
const tourEl = document.getElementById('tour');
const flowLegend = document.getElementById('flowLegend');
const quizEl = document.getElementById('quiz');
const hintRotate = document.getElementById('hintRotate');
const tooltip = document.getElementById('tooltip');
const dock = document.getElementById('dock');

/* ---------- мітки компонентів ---------- */
const labelEls = {};
{
  const wrap = document.getElementById('labels');
  for (const c of COMPONENTS) {
    const el = document.createElement('div');
    el.className = 'lbl';
    el.innerHTML = `<i style="color:${c.css};background:${c.css}"></i>${c.name.replace(/ \(.+\)/, '')}`;
    wrap.appendChild(el);
    labelEls[c.id] = el;
  }
}

const _lv = new THREE.Vector3();
export function updateLabels() {
  for (const c of COMPONENTS) {
    const el = labelEls[c.id];
    const active = (state.hoverId === c.id || state.selectedId === c.id);
    if (!state.labelsOn || state.mode === 'tour' ||
        (state.selectedId && state.selectedId !== c.id) ||
        (!active && state.explodeT < 0.45)) {
      el.style.opacity = 0;
      continue;
    }
    groups[c.id].getWorldPosition(_lv);
    _lv.y += 0.55;
    _lv.project(camera);
    if (_lv.z > 1) { el.style.opacity = 0; continue; }
    el.style.opacity = active ? 1 : 0.55;
    el.style.left = ((_lv.x * 0.5 + 0.5) * innerWidth) + 'px';
    el.style.top  = ((-_lv.y * 0.5 + 0.5) * innerHeight) + 'px';
  }
}

/* ---------- док ---------- */
for (const c of COMPONENTS) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.dataset.id = c.id;
  b.style.setProperty('--chip-bg', c.css);
  b.style.setProperty('--chip-glow', c.css + '88');
  b.innerHTML = `${ICONS[c.id]}<span>${c.name}</span>`;
  b.onclick = () => select(state.selectedId === c.id ? null : c.id);
  dock.appendChild(b);
}
function refreshDock() {
  dock.querySelectorAll('.chip').forEach(ch => ch.classList.toggle('on', ch.dataset.id === state.selectedId));
}

/* ---------- камера ---------- */
export function resetView() {
  state.focusAnim = {
    fromT: controls.target.clone(), toT: HOME_TARGET.clone(),
    fromC: camera.position.clone(), toC: HOME_CAM.clone(),
    t: 0
  };
}

function flyTo(id) {
  const box = new THREE.Box3().setFromObject(groups[id]);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  const dist = THREE.MathUtils.clamp(size * 1.6 + 2.2, 3.8, 10);
  const dir = camera.position.clone().sub(controls.target).normalize();
  dir.y = Math.max(dir.y, 0.35); dir.normalize();
  state.focusAnim = {
    fromT: controls.target.clone(), toT: center,
    fromC: camera.position.clone(), toC: center.clone().add(dir.multiplyScalar(dist)),
    t: 0
  };
}

/* ---------- вибір компонента / панель ---------- */
export function select(id, { fly = true } = {}) {
  state.selectedId = id;
  refreshDock();
  if (!id) {
    panel.classList.add('hide');
    if (state.mode === 'explore') intro.classList.remove('hide');
    return;
  }
  intro.classList.add('hide');
  const c = byId[id];
  state.factIdx[id] = state.factIdx[id] ?? 0;
  const tag = document.getElementById('pTag');
  tag.innerHTML = `${ICONS[id]}${c.tag}`;
  tag.style.setProperty('--tag-bg', c.css + '22');
  tag.style.setProperty('--tag-fg', c.css);
  document.getElementById('pName').textContent = c.name;
  document.getElementById('pDesc').textContent = c.desc;
  document.getElementById('pDetails').textContent = c.details;
  document.getElementById('pSpecs').innerHTML =
    Object.entries(c.specs).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  document.getElementById('pFact').textContent = c.facts[state.factIdx[id] % c.facts.length];
  document.getElementById('pMoreFact').style.display = c.facts.length > 1 ? '' : 'none';
  const links = document.getElementById('pLinks');
  links.innerHTML = '';
  c.links.forEach(lid => {
    const lc = byId[lid];
    const b = document.createElement('button');
    b.innerHTML = `<i style="background:${lc.css}"></i>${lc.name}`;
    b.onclick = () => select(lid);
    links.appendChild(b);
  });
  panel.classList.remove('hide');
  if (fly) flyTo(id);
}

document.getElementById('pClose').onclick = () => select(null);
document.getElementById('pMoreFact').onclick = () => {
  const c = byId[state.selectedId]; if (!c) return;
  state.factIdx[state.selectedId] = (state.factIdx[state.selectedId] + 1) % c.facts.length;
  const el = document.getElementById('pFact');
  el.style.opacity = 0;
  setTimeout(() => { el.textContent = c.facts[state.factIdx[state.selectedId]]; el.style.opacity = 1; }, 180);
};

/* ---------- режими ---------- */
const modeButtons = document.querySelectorAll('#modebar .mbtn');
modeButtons.forEach(b => b.onclick = () => setMode(b.dataset.mode));

export function setMode(m) {
  if (m === 'quiz') { openQuiz(); return; }
  state.mode = m;
  document.body.className = 'mode-' + m;
  modeButtons.forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  tourEl.classList.toggle('hide', m !== 'tour');
  flowLegend.classList.toggle('hide', m !== 'flow');
  flowGroup.visible = (m === 'flow');
  if (m === 'tour') { select(null); intro.classList.add('hide'); tourStep = 0; showTourStep(); }
  else if (m === 'flow') {
    select(null); intro.classList.add('hide');
    state.explodeTarget = Math.max(state.explodeTarget, 0.25); syncExplodeUI(); resetView();
  }
  else { if (!state.selectedId) intro.classList.remove('hide'); }
}

/* ---------- слайдер складання ---------- */
const range = document.getElementById('explodeRange');
const explodeVal = document.getElementById('explodeVal');
function syncExplodeUI() {
  range.value = Math.round(state.explodeTarget * 100);
  range.style.setProperty('--fill', range.value + '%');
  explodeVal.textContent = state.explodeTarget < 0.05 ? 'Зібрано'
    : state.explodeTarget > 0.95 ? 'Розібрано'
    : Math.round(state.explodeTarget * 100) + '%';
}
range.oninput = () => { state.explodeTarget = range.value / 100; syncExplodeUI(); };
syncExplodeUI();

/* ---------- перемикачі ---------- */
const btnRotate = document.getElementById('btnRotate');
btnRotate.onclick = () => { controls.autoRotate = !controls.autoRotate; btnRotate.classList.toggle('on', controls.autoRotate); };
const btnLabels = document.getElementById('btnLabels');
btnLabels.onclick = () => { state.labelsOn = !state.labelsOn; btnLabels.classList.toggle('on', state.labelsOn); };

/* ---------- екскурсія ---------- */
let tourStep = 0;
const tStep = document.getElementById('tStep'), tBar = document.getElementById('tBar'),
      tTitle = document.getElementById('tTitle'), tText = document.getElementById('tText'),
      tPrev = document.getElementById('tPrev'), tNext = document.getElementById('tNext');

function showTourStep() {
  const s = TOUR[tourStep];
  tStep.textContent = `Крок ${tourStep + 1} / ${TOUR.length}`;
  tBar.style.width = ((tourStep + 1) / TOUR.length * 100) + '%';
  tTitle.textContent = s.title;
  tText.textContent = s.text;
  tPrev.style.visibility = tourStep === 0 ? 'hidden' : 'visible';
  tNext.textContent = tourStep === TOUR.length - 1 ? 'Завершити ✓' : 'Далі →';
  if (s.id) { select(s.id, { fly: true }); }
  else { select(null); panel.classList.add('hide'); resetView(); }
}
tPrev.onclick = () => { if (tourStep > 0) { tourStep--; showTourStep(); } };
tNext.onclick = () => {
  if (tourStep < TOUR.length - 1) { tourStep++; showTourStep(); }
  else { setMode('explore'); resetView(); }
};

/* ---------- тест ---------- */
let qIdx = 0, qScore = 0, qAnswered = false, qOrder = [];
const qBody = document.getElementById('qBody');
document.getElementById('qClose').onclick = closeQuiz;

function openQuiz() {
  qOrder = [...QUIZ].sort(() => Math.random() - 0.5);
  qIdx = 0; qScore = 0;
  quizEl.classList.remove('hide');
  renderQuestion();
}
export function closeQuiz() { quizEl.classList.add('hide'); }
export function quizIsOpen() { return !quizEl.classList.contains('hide'); }

function renderQuestion() {
  if (qIdx >= qOrder.length) { renderResult(); return; }
  qAnswered = false;
  const q = qOrder[qIdx];
  qBody.innerHTML = `
    <div class="meta">
      <span class="n">Питання ${qIdx + 1} / ${qOrder.length}</span>
      <div class="bar"><i style="width:${(qIdx) / qOrder.length * 100}%"></i></div>
      <span class="score">${qScore} ✓</span>
    </div>
    <h3>${q.q}</h3>
    <div class="opts">${q.a.map((o, i) =>
      `<button class="opt" data-i="${i}"><span class="key">${'АБВГ'[i]}</span>${o}</button>`).join('')}
    </div>
    <div id="qExplain"></div>
    <div class="qnav" id="qNav" style="display:none"><button id="qNextBtn">${qIdx === qOrder.length - 1 ? 'Результат' : 'Далі →'}</button></div>`;
  qBody.querySelectorAll('.opt').forEach(b => b.onclick = () => answer(+b.dataset.i));
}

function answer(i) {
  if (qAnswered) return;
  qAnswered = true;
  const q = qOrder[qIdx];
  const opts = qBody.querySelectorAll('.opt');
  opts.forEach(b => b.disabled = true);
  opts[q.c].classList.add('correct');
  if (i === q.c) qScore++;
  else opts[i].classList.add('wrong');
  document.getElementById('qExplain').innerHTML =
    `<div class="explain">${i === q.c ? '✅ Правильно! ' : '❌ Не зовсім. '}${q.e}</div>`;
  document.getElementById('qNav').style.display = '';
  document.getElementById('qNextBtn').onclick = () => { qIdx++; renderQuestion(); };
  qBody.querySelector('.meta .score').textContent = `${qScore} ✓`;
}

function renderResult() {
  const pct = Math.round(qScore / qOrder.length * 100);
  const grade = pct === 100 ? 'Бездоганно! Ви — справжній системний архітектор. 🏆'
    : pct >= 80 ? 'Чудовий результат! Архітектура ПК вам підкорилася. 🎉'
    : pct >= 60 ? 'Непогано! Перегляньте Екскурсію ще раз — і буде ідеально.'
    : 'Гарний старт! Пройдіть режим «Екскурсія» та спробуйте знову.';
  qBody.innerHTML = `
    <div class="result">
      <div class="big">${qScore}/${qOrder.length}</div>
      <h3>${pct}% правильних відповідей</h3>
      <p>${grade}</p>
      <button class="again" id="qAgain">Пройти ще раз</button>
    </div>`;
  document.getElementById('qAgain').onclick = openQuiz;
}

/* ---------- взаємодія зі сценою ---------- */
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downXY = null;

function updatePointer(e) {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / innerHeight) * 2 + 1;
}

renderer.domElement.addEventListener('pointerdown', e => {
  downXY = [e.clientX, e.clientY];
  hintRotate.classList.add('hide');
});
renderer.domElement.addEventListener('pointerup', e => {
  if (!downXY) return;
  const dx = e.clientX - downXY[0], dy = e.clientY - downXY[1];
  downXY = null;
  if (dx * dx + dy * dy > 36) return; // це було обертання, не клік
  updatePointer(e);
  ray.setFromCamera(pointer, camera);
  const hit = ray.intersectObjects(clickables, false)[0];
  if (hit) select(hit.object.userData.cid === state.selectedId ? null : hit.object.userData.cid);
  else if (state.mode === 'explore') select(null);
});
renderer.domElement.addEventListener('pointermove', e => {
  updatePointer(e);
  ray.setFromCamera(pointer, camera);
  const hit = ray.intersectObjects(clickables, false)[0];
  const id = hit ? hit.object.userData.cid : null;
  if (id !== state.hoverId) {
    state.hoverId = id;
    renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
    if (id) {
      tooltip.textContent = byId[id].name;
      tooltip.style.borderColor = byId[id].css + '66';
      tooltip.style.opacity = 1;
    } else tooltip.style.opacity = 0;
  }
  if (id) { tooltip.style.left = e.clientX + 'px'; tooltip.style.top = e.clientY + 'px'; }
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (quizIsOpen()) closeQuiz();
    else select(null);
  }
  if (state.mode === 'tour') {
    if (e.key === 'ArrowRight') tNext.click();
    if (e.key === 'ArrowLeft') tPrev.click();
  }
});

setTimeout(() => hintRotate.classList.add('hide'), 9000);
