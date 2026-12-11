import { DEFAULT_STATE, normalizeState, solveMirror, screenProjection, traceRays, describeExperiment } from './physics.js';
import { makeObservation, sanitizeRecords, observationsCSV, MAX_RECORDS } from './notebook.js';
import { RayDiagram } from './diagram.js';
import { paintScreen } from './screen.js';

const $ = id => document.getElementById(id);
const KEY = 'light-atelier-mirror-v1';
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let storageWarning = false;
function readSaved() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } }
const saved = readSaved();
let state = normalizeState(saved.state), records = sanitizeRecords(saved.records);
if (motionPreference.matches) state.animate = false;
let bench = null, benchPromise = null, threeFailed = false;
let renderQueued = false, pendingFit = false, toastTimer, saveTimer, summaryTimer;
const taskCompletion = new Set(Array.isArray(saved.completed) ? saved.completed.filter(id => typeof id === 'string') : []);
const diagram = new RayDiagram($('ray-diagram'), patch => setState(patch));

const PRESETS = Object.freeze({
  beyond: { mirror: 'concave', distance: 30, focalLength: 10, screen: 23, height: 4, tilt: 0 },
  centre: { mirror: 'concave', distance: 20, focalLength: 10, screen: 28, height: 4, tilt: 0 },
  between: { mirror: 'concave', distance: 15, focalLength: 10, screen: 20, height: 2, tilt: 0 },
  inside: { mirror: 'concave', distance: 5, focalLength: 10, screen: 15, height: 4, tilt: 0 },
  focus: { mirror: 'concave', distance: 10, focalLength: 10, screen: 20, height: 4, tilt: 0 },
  convex: { mirror: 'convex', distance: 30, focalLength: 10, screen: 15, height: 4, tilt: 0 },
  plane: { mirror: 'plane', distance: 12, focalLength: 10, screen: 15, height: 4, tilt: 0 },
  rotation: { mirror: 'plane', distance: 12, focalLength: 10, screen: 15, height: 4, tilt: 15 },
});

const TASKS = [
  { id: 'far', title: 'Catch a real image', preset: 'beyond', body: 'Use a concave mirror with focal length 10 cm and an object 30 cm away. Move the screen until the arrow is sharp.',
    advanced: 'Predict signed v and m before moving the screen. Record your focused screen distance and verify the mirror formula.',
    check: (s, r, p) => s.mirror === 'concave' && near(s.distance, 30) && near(s.focalLength, 10) && p.focused,
    success: 'The screen is at 15 cm. The real image is inverted and half-size: v = −15 cm, m = −0.5.' },
  { id: 'centre', title: 'Meet at the centre', preset: 'centre', body: 'Keep the concave focal length at 10 cm. Place the object 20 cm away, then bring its image into focus.',
    advanced: 'Compare u and v at the centre of curvature. Use the equal-sized image to check m = −1.',
    check: (s, r, p) => s.mirror === 'concave' && near(s.distance, 20) && near(s.focalLength, 10) && p.focused,
    success: 'Object and image are both 20 cm in front of the mirror. The image is inverted and the same size: m = −1.' },
  { id: 'between', title: 'Beyond the centre', preset: 'between', body: 'Place a 2 cm object 15 cm from a concave mirror with focal length 10 cm. Find a sharp image and compare its size.',
    advanced: 'For u = −15 cm and f = −10 cm, calculate the conjugate. Compare the height ratio with −v/u.',
    check: (s, r, p) => s.mirror === 'concave' && near(s.distance, 15) && near(s.focalLength, 10) && near(s.height, 2) && p.focused,
    success: 'The screen focuses at 30 cm. The image is inverted and twice as large: v = −30 cm, m = −2.' },
  { id: 'convex', title: 'The image you cannot catch', preset: 'convex', body: 'Try to capture the image of a convex mirror on the screen. Why does no screen position make it sharp?',
    advanced: 'For u = −30 cm and f = +10 cm, calculate v. Use its sign to distinguish a virtual image from a real crossing.',
    question: 'Why can the image not be projected?', options: [['', 'Choose your explanation'], ['diverge', 'Reflected rays diverge; only extensions meet'], ['screen', 'The screen is on the wrong side'], ['light', 'No light reflects from convex mirrors']],
    check: (s, r, p, answer) => s.mirror === 'convex' && near(s.distance, 30) && near(s.focalLength, 10) && answer === 'diverge',
    success: 'Correct. The image is virtual, 7.5 cm behind the mirror. Only backward extensions meet there; a screen cannot capture it.' },
  { id: 'rotation', title: 'Twice the turn', preset: 'rotation', body: 'Keep the object fixed. Rotate the plane mirror to +15°. By how many degrees does the reflected pole ray turn from its zero-rotation direction?',
    advanced: 'Compare incident and reflected angles from the moving normal, then test the 2α relation for a fixed incident ray.',
    question: 'Reflected ray rotation (degrees)', numeric: true,
    check: (s, r, p, answer) => s.mirror === 'plane' && near(s.tilt, 15) && answer !== '' && near(Number(answer), 30),
    success: 'A 15° mirror rotation gives a 30° reflected-ray rotation. The incidence and reflection angles remain equal.' },
  { id: 'inside', title: 'Inside the focus', preset: 'inside', body: 'Place the object 5 cm from a concave mirror with focal length 10 cm. Compare the virtual image with the object.',
    advanced: 'Predict the signs of v and m. Trace backward extensions to verify v = +10 cm and m = +2.',
    question: 'What kind of image appears?', options: [['', 'Choose an image description'], ['upright', 'Upright, enlarged, and virtual'], ['inverted', 'Inverted, enlarged, and real'], ['small', 'Upright, diminished, and real']],
    check: (s, r, p, answer) => s.mirror === 'concave' && near(s.distance, 5) && near(s.focalLength, 10) && answer === 'upright',
    success: 'The image is upright, enlarged, and virtual. It is 10 cm behind the mirror with magnification +2.' },
];
function near(a, b) { return Math.abs(a - b) < .05; }
function fmt(value, places = 2) { return Number.isFinite(value) ? Number(value.toFixed(places)).toString().replace('-', '−') : '∞'; }
function signed(value, places = 2) { return (value > 0 ? '+' : '') + fmt(value, places); }
function titleCase(value) { return value.charAt(0).toUpperCase() + value.slice(1); }

function applyHash() {
  const params = new URLSearchParams(location.hash.slice(1)), patch = {};
  for (const [short, key] of Object.entries({ d: 'distance', f: 'focalLength', h: 'height', s: 'screen', a: 'aperture', t: 'tilt' })) {
    if (params.has(short) && params.get(short).trim() !== '') {
      const number = Number(params.get(short)); if (Number.isFinite(number)) patch[key] = number;
    }
  }
  for (const key of ['mirror', 'grade', 'view']) if (params.has(key)) patch[key] = params.get(key);
  if (Object.keys(patch).length) state = normalizeState({ ...state, ...patch });
}
applyHash();
window.addEventListener('hashchange', () => { applyHash(); setState({}, { fit: true }); });

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ state, records, completed: [...taskCompletion].filter(id => TASKS.some(task => task.id === id)) })); }
    catch { if (!storageWarning) { toast('Browser storage is unavailable. Export CSV to keep your observations.'); storageWarning = true; } }
  }, 150);
}
function toast(message) {
  clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
function setState(patch, options = {}) {
  state = normalizeState({ ...state, ...patch });
  pendingFit ||= Boolean(options.fit); save();
  if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }
}
function loadPreset(name) {
  if (!PRESETS[name]) return;
  setState({ ...PRESETS[name], aperture: 12, showRays: true, showExtensions: true, showScreen: true }, { fit: true });
  $('preset-select').value = name;
}

async function ensureBench() {
  if (bench || benchPromise || threeFailed) return;
  $('loading-indicator').hidden = false;
  benchPromise = import('./bench3d.js').then(({ OpticalBench }) => {
    bench = new OpticalBench($('three-container'), patch => setState(patch), fail3D);
    const result = solveMirror(state); bench.update(state, result, screenProjection(state, result));
    bench.setActive(state.view === '3d' && !document.hidden);
    $('loading-indicator').hidden = true;
  }).catch(() => fail3D('3D graphics are unavailable in this browser. The fully functional 2D laboratory is ready to use.'));
}
function fail3D(message) {
  threeFailed = true; $('loading-indicator').hidden = true;
  const viewButton = document.querySelector('[data-view="3d"]');
  viewButton.disabled = true; viewButton.title = 'WebGL 2 is unavailable. Use the 2D laboratory.';
  setState({ view: '2d' }); toast(message);
}

const rangeBindings = [
  ['object-distance', 'object-number', 'distance'], ['focal-length', 'focal-number', 'focalLength'],
  ['screen-distance', 'screen-number', 'screen'], ['mirror-tilt', 'tilt-number', 'tilt'],
  ['object-height', null, 'height'], ['aperture', null, 'aperture'],
];
for (const [rangeId, numberId, key] of rangeBindings) {
  $(rangeId).addEventListener('input', event => setState({ [key]: Number(event.target.value) }));
  if (numberId) $(numberId).addEventListener('input', event => {
    const value = Number(event.target.value), range = $(rangeId);
    // Update valid edits immediately; allow incomplete typing until blur commits it.
    if (event.target.value.trim() !== '' && Number.isFinite(value)
      && value >= Number(range.min) && value <= Number(range.max)) setState({ [key]: value });
  });
  if (numberId) $(numberId).addEventListener('change', event => {
    const value = Number(event.target.value);
    if (event.target.value.trim() !== '' && Number.isFinite(value)) setState({ [key]: value });
    event.target.value = state[key];
  });
}
for (const [id, key] of [['show-rays', 'showRays'], ['show-extensions', 'showExtensions'], ['show-screen', 'showScreen'], ['hide-answers', 'hideAnswers']]) {
  $(id).addEventListener('change', event => setState({ [key]: event.target.checked }));
}
document.querySelectorAll('[data-mirror]').forEach(button => button.addEventListener('click', () => {
  $('preset-select').value = '';
  setState({ mirror: button.dataset.mirror, tilt: 0 }, { fit: true });
}));
document.querySelectorAll('[data-grade]').forEach(button => button.addEventListener('click', () => setState({ grade: button.dataset.grade })));
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => setState({ view: button.dataset.view }, { fit: true })));
const modeButtons = [...document.querySelectorAll('[data-mode]')];
modeButtons.forEach(button => {
  button.addEventListener('click', () => setState({ mode: button.dataset.mode }));
  button.addEventListener('keydown', event => {
    let index = modeButtons.indexOf(button);
    if (event.key === 'ArrowRight') index = (index + 1) % modeButtons.length;
    else if (event.key === 'ArrowLeft') index = (index + modeButtons.length - 1) % modeButtons.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = modeButtons.length - 1;
    else return;
    event.preventDefault(); modeButtons[index].focus(); setState({ mode: modeButtons[index].dataset.mode });
  });
});
$('preset-select').addEventListener('change', event => loadPreset(event.target.value));
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => loadPreset(button.dataset.preset)));
$('reset-button').addEventListener('click', () => {
  const { mode, grade, view, hideAnswers } = state;
  state = normalizeState({ ...DEFAULT_STATE, mode, grade, view, hideAnswers, animate: !motionPreference.matches });
  $('preset-select').value = ''; setState({}, { fit: true }); toast('Apparatus reset. Your notebook and completed tasks are kept.');
});
$('camera-reset').addEventListener('click', () => { if (state.view === '3d') bench?.fit(); else diagram.fit(); });
$('animate-button').addEventListener('click', () => setState({ animate: !state.animate }));
$('autofocus-button').addEventListener('click', () => {
  const result = solveMirror(state);
  if (result.classification === 'real' && Math.abs(result.v) >= 2 && Math.abs(result.v) <= 80) {
    setState({ screen: Math.abs(result.v), showScreen: true }); toast('Screen moved to the calculated image plane.');
  }
});
motionPreference.addEventListener('change', event => { if (event.matches) setState({ animate: false }); });
document.addEventListener('visibilitychange', () => bench?.setActive(state.view === '3d' && !document.hidden));

function render() {
  const result = solveMirror(state), projection = screenProjection(state, result), advanced = state.grade === 'advanced';
  document.body.classList.toggle('answers-hidden', state.hideAnswers);
  for (const [rangeId, numberId, key] of rangeBindings) {
    const range = $(rangeId); range.value = state[key];
    range.style.setProperty('--range-progress', `${(state[key] - Number(range.min)) / (Number(range.max) - Number(range.min)) * 100}%`);
    range.setAttribute('aria-valuetext', `${fmt(state[key])} ${key === 'tilt' ? 'degrees' : 'centimetres'}`);
    if (numberId && document.activeElement !== $(numberId)) $(numberId).value = state[key];
  }
  for (const [id, key] of [['show-rays', 'showRays'], ['show-extensions', 'showExtensions'], ['show-screen', 'showScreen'], ['hide-answers', 'hideAnswers']]) $(id).checked = state[key];
  for (const key of ['grade', 'mirror', 'view']) document.querySelectorAll(`[data-${key}]`).forEach(button => button.setAttribute('aria-pressed', String(button.dataset[key] === state[key])));
  modeButtons.forEach(button => {
    const active = button.dataset.mode === state.mode; button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
    $(`panel-${button.dataset.mode}`).hidden = !active;
  });
  $('grade-caption').textContent = advanced ? 'Board & enrichment · Signed optics' : 'Foundation · Visual intuition';
  $('object-output').textContent = advanced ? `u = ${fmt(result.u)} cm` : `${fmt(state.distance)} cm`;
  $('focal-output').textContent = advanced ? `f = ${signed(result.f)} cm` : `${fmt(state.focalLength)} cm`;
  $('screen-output').textContent = advanced ? `x = −${fmt(state.screen)} cm` : `${fmt(state.screen)} cm`;
  $('height-output').textContent = `${fmt(state.height)} cm`; $('aperture-output').textContent = `${fmt(state.aperture)} cm`;
  $('tilt-output').textContent = `${signed(state.tilt, 0)}°`;
  $('focal-control').hidden = state.mirror === 'plane'; $('tilt-control').hidden = state.mirror !== 'plane';
  $('mirror-indicator').textContent = `${titleCase(state.mirror)} mirror`;
  $('animate-button').setAttribute('aria-pressed', String(state.animate));
  $('plane-readout').hidden = state.mirror !== 'plane' || state.hideAnswers;
  $('incidence-value').textContent = `${fmt(result.incidence ?? 0, 1)}°`;
  $('reflection-value').textContent = `${fmt(result.reflection ?? 0, 1)}°`;
  $('rotation-value').textContent = `${signed(result.reflectedRotation ?? 0, 0)}°`;
  $('image-badge').classList.toggle('is-virtual', result.classification !== 'real');
  $('image-badge').textContent = state.hideAnswers ? 'Prediction mode · Calculated image hidden'
    : result.classification === 'afocal' ? 'At the focus · Parallel reflected rays'
      : `${titleCase(result.classification)} · ${titleCase(result.orientation)} · ${titleCase(result.size)}`;
  $('result-distance-label').textContent = `IMAGE DISTANCE${advanced ? ' · v' : ''}${state.mirror === 'plane' && state.tilt ? ' (NORMAL)' : ''}`;
  $('result-distance').innerHTML = state.hideAnswers ? 'Hidden' : `${advanced ? signed(result.v) : fmt(Math.abs(result.v))} <small>${Number.isFinite(result.v) ? 'cm' : ''}</small>`;
  $('result-magnification').innerHTML = state.hideAnswers ? 'Hidden' : result.m === null ? '—' : `${advanced ? signed(result.m) : fmt(Math.abs(result.m))}<small>×</small>`;
  $('result-location').textContent = state.hideAnswers ? 'Make a prediction first' : result.classification === 'afocal' ? 'no finite image plane' : result.v < 0 ? 'in front of mirror' : 'behind the mirror';
  $('result-size').textContent = state.hideAnswers ? 'Make a prediction first' : result.size;
  $('result-nature').textContent = state.hideAnswers ? 'Predict first' : result.classification === 'afocal' ? 'At infinity' : `${titleCase(result.classification)} image`;
  $('result-nature').style.color = result.classification === 'real' ? 'var(--mint)' : 'var(--purple)';
  $('result-orientation').textContent = state.hideAnswers ? 'Answers hidden by teacher' : result.classification === 'afocal' ? 'collimated reflected beam' : `${result.orientation} · ${result.classification === 'real' ? 'can be projected' : 'cannot be projected'}`;
  const summary = state.hideAnswers ? 'Calculated answers are hidden. Make a prediction, adjust the apparatus, and observe the screen.' : describeExperiment(state, result);
  if ($('experiment-summary').textContent !== summary) {
    clearTimeout(summaryTimer); summaryTimer = setTimeout(() => { $('experiment-summary').textContent = summary; }, 200);
  }
  $('live-explanation').textContent = summary;
  $('explain-level').textContent = advanced ? 'GRADE 12 · BOARD & ENRICHMENT' : 'GRADE 10 · FOUNDATION';
  $('investigate-level').textContent = advanced ? 'GRADE 12 · QUANTITATIVE INQUIRY' : 'GRADE 10 · GUIDED INQUIRY';
  $('advanced-explanation').hidden = !advanced;
  $('plane-convention').hidden = !(advanced && state.mirror === 'plane');
  $('worked-equation').textContent = state.hideAnswers ? 'Numerical substitution hidden.' : result.classification === 'afocal'
    ? `1/v = 1/(${fmt(result.f)}) − 1/(${fmt(result.u)}) = 0. The image is at infinity.`
    : state.mirror === 'plane' ? `1/f = 0; u = ${fmt(result.u)} cm, v = ${fmt(result.v)} cm, and m = +1.`
      : `1/v = 1/(${fmt(result.f)}) − 1/(${fmt(result.u)}) = ${fmt(1 / result.v, 4)} cm⁻¹; v = ${signed(result.v)} cm; m = ${signed(result.m)}.`;
  if (advanced && state.mode === 'explain' && !state.hideAnswers) renderGraph(result);
  $('screen-distance').disabled = !state.showScreen; $('screen-number').disabled = !state.showScreen;
  $('autofocus-button').hidden = state.mode === 'investigate' || state.hideAnswers;
  $('autofocus-button').disabled = result.classification !== 'real' || Math.abs(result.v) < 2 || Math.abs(result.v) > 80;
  paintScreen($('screen-preview'), state, projection);
  $('screen-preview').setAttribute('aria-label', state.hideAnswers ? 'Observed light on the screen; calculated focus feedback is hidden.' : projection.status);
  document.querySelector('.screen-feedback').classList.toggle('focused', projection.focused && !state.hideAnswers);
  $('screen-status').textContent = state.hideAnswers ? 'Observe the screen' : !state.showScreen ? 'Screen hidden' : projection.focused ? 'Sharp image found' : projection.available ? 'Move to focus' : result.classification === 'afocal' ? 'No finite focus' : 'No projectable image';
  $('blur-label').textContent = state.hideAnswers ? 'Predict where it will focus' : projection.blur === null ? 'Try a real-image setup' : `Blur diameter: ${fmt(projection.blur)} cm${!projection.onScreen ? ' · partly off screen' : ''}`;
  const clipped = traceRays(state, result).clipped;
  $('aperture-notice').hidden = clipped === 0;
  $('aperture-notice').textContent = `${clipped} principal ${clipped === 1 ? 'ray is' : 'rays are'} clipped by the aperture. Faint rays mark the aperture edges.`;
  const is3D = state.view === '3d';
  $('three-container').hidden = !is3D;
  // SVG elements do not implement HTMLElement.hidden in every browser.
  $('ray-diagram').toggleAttribute('hidden', is3D);
  $('loading-indicator').hidden = !is3D || Boolean(bench) || threeFailed;
  $('stage-hint').textContent = is3D ? 'Drag the object or screen · Drag empty space to orbit' : 'Drag the object or screen · Solid rays are actual light';
  if (is3D) { ensureBench(); if (bench) { bench.update(state, result, projection); bench.setActive(!document.hidden); } }
  else { bench?.setActive(false); diagram.update(state, result); }
  if (pendingFit) { if (is3D) bench?.fit(); else diagram.fit(); pendingFit = false; }
  renderTaskState(); renderReferenceCases(); updateNotebookCount();
  if ($('notebook-dialog').open) renderNotebook();
}

function renderGraph(result) {
  const svg = $('reciprocal-graph'), W = 420, H = 260, L = 58, T = 24, R = 20, B = 48;
  const xMin = -.5, xMax = 0, yMin = -.24, yMax = .74;
  const X = x => L + (x - xMin) / (xMax - xMin) * (W - L - R);
  const Y = y => H - B - (y - yMin) / (yMax - yMin) * (H - T - B);
  const intercept = Number.isFinite(result.f) ? 1 / result.f : 0;
  let html = '<title>Reciprocal mirror plot</title><desc>A straight line of slope minus one. The highlighted point is the current experiment. Units are inverse centimetres.</desc>';
  for (const x of [-.5, -.4, -.3, -.2, -.1, 0]) html += `<path d="M${X(x)} ${T}V${H - B}" stroke="#2d3e44"/><text x="${X(x)}" y="${H - B + 21}" text-anchor="middle" fill="#a8bbc0" font-size="11">${fmt(x, 1)}</text>`;
  for (const y of [-.2, 0, .2, .4, .6]) html += `<path d="M${L} ${Y(y)}H${W - R}" stroke="#2d3e44"/><text x="${L - 10}" y="${Y(y) + 4}" text-anchor="end" fill="#a8bbc0" font-size="11">${fmt(y, 1)}</text>`;
  html += `<path d="M${X(xMin)},${Y(intercept - xMin)}L${X(xMax)},${Y(intercept - xMax)}" stroke="#75e5cf" stroke-width="2"/><path d="M${L} ${Y(0)}H${W - R}" stroke="#8daba6"/><path d="M${X(0)} ${T}V${H - B}" stroke="#8daba6"/>`;
  const currentX = 1 / result.u, currentY = result.classification === 'afocal' ? 0 : 1 / result.v;
  html += `<circle cx="${X(currentX)}" cy="${Y(currentY)}" r="5" fill="#daf5a0" stroke="#15211a" stroke-width="2"/><text x="${L}" y="14" fill="#bfd0d0" font-size="12">1/v (cm⁻¹)</text><text x="${W / 2}" y="${H - 5}" fill="#bfd0d0" font-size="12" text-anchor="middle">1/u (cm⁻¹)</text>`;
  svg.innerHTML = html;
}

function buildTasks() {
  const container = $('task-list');
  for (const task of TASKS) {
    const article = document.createElement('article'); article.className = 'task-card'; article.dataset.task = task.id;
    article.innerHTML = `<span class="task-grade">GUIDED EXPERIMENT</span><h3>${task.title}</h3><p>${task.body}</p><p class="task-extra" hidden>${task.advanced}</p>`;
    if (task.options) {
      const label = document.createElement('label'); label.htmlFor = `answer-${task.id}`; label.textContent = task.question;
      const select = document.createElement('select'); select.id = label.htmlFor;
      for (const [value, text] of task.options) select.add(new Option(text, value)); article.append(label, select);
    } else if (task.numeric) {
      const label = document.createElement('label'); label.htmlFor = `answer-${task.id}`; label.textContent = task.question;
      const input = document.createElement('input'); input.type = 'number'; input.id = label.htmlFor; input.min = '0'; input.max = '180'; input.step = '1'; article.append(label, input);
    }
    const actions = document.createElement('div'); actions.className = 'task-actions';
    const setup = document.createElement('button'); setup.className = 'button button-outline'; setup.textContent = 'Set up'; setup.dataset.setupTask = task.id;
    setup.addEventListener('click', () => { loadPreset(task.preset); toast(`Ready: ${task.title}. Adjust the apparatus, then check your result.`); });
    const check = document.createElement('button'); check.className = 'button button-primary'; check.textContent = 'Check'; check.dataset.checkTask = task.id;
    check.addEventListener('click', () => checkTask(task)); actions.append(setup, check); article.append(actions);
    const feedback = document.createElement('p'); feedback.className = 'task-feedback'; feedback.id = `feedback-${task.id}`; feedback.setAttribute('role', 'status'); feedback.setAttribute('aria-live', 'polite'); article.append(feedback); container.append(article);
  }
}
function checkTask(task) {
  const result = solveMirror(state), projection = screenProjection(state, result), answer = $(`answer-${task.id}`)?.value ?? '';
  const success = task.check(state, result, projection, answer);
  if (success) {
    taskCompletion.add(task.id); save();
    $(`feedback-${task.id}`).textContent = state.hideAnswers ? 'Experiment complete. Reveal answers to discuss the result.'
      : state.grade === 'advanced' ? task.success : task.success.replace(/: v = .*|: m = .*/, '.').replace(/ It is 10 cm.*$/, '');
  } else $(`feedback-${task.id}`).textContent = task.options || task.numeric
    ? 'Check the apparatus settings and your explanation, then try again.'
    : 'Use the specified object and focal distances, keep the screen visible, and move it until the arrow is sharp.';
  renderTaskState();
}
function renderTaskState() {
  for (const task of TASKS) {
    const article = document.querySelector(`[data-task="${task.id}"]`), complete = taskCompletion.has(task.id);
    article.classList.toggle('complete', complete);
    article.querySelector('.task-grade').textContent = complete ? 'COMPLETED' : state.grade === 'advanced' ? 'GRADE 12 · INVESTIGATE' : 'GRADE 10 · INVESTIGATE';
    article.querySelector('.task-extra').hidden = state.grade !== 'advanced' || state.hideAnswers;
    if (state.hideAnswers && $(`feedback-${task.id}`).textContent) $(`feedback-${task.id}`).textContent = complete ? 'Experiment complete. Reveal answers to discuss the result.' : 'Check your settings and prediction.';
  }
  $('task-progress').textContent = `${TASKS.filter(task => taskCompletion.has(task.id)).length} of ${TASKS.length} complete.`;
}

const REFERENCES = [
  ['beyond', 'Concave · Beyond C', -30, -15, -.5], ['centre', 'Concave · At C', -20, -20, -1],
  ['between', 'Concave · Between C and F', -15, -30, -2], ['inside', 'Concave · Inside F', -5, 10, 2],
  ['focus', 'Concave · At F', -10, Infinity, null], ['convex', 'Convex', -30, 7.5, .25], ['plane', 'Plane', -12, 12, 1],
];
function renderReferenceCases() {
  const body = $('reference-cases');
  if (!body.children.length) for (const [preset, label, u] of REFERENCES) {
    const row = body.insertRow(); row.insertCell().textContent = label; row.insertCell().textContent = fmt(u);
    row.insertCell(); row.insertCell(); const cell = row.insertCell();
    const button = document.createElement('button'); button.className = 'button button-outline'; button.textContent = 'Load setup';
    button.addEventListener('click', () => loadPreset(preset)); cell.append(button);
  }
  REFERENCES.forEach(([, , , v, m], index) => {
    body.rows[index].cells[2].textContent = state.hideAnswers ? 'Hidden' : signed(v);
    body.rows[index].cells[3].textContent = state.hideAnswers ? 'Hidden' : m === null ? '—' : signed(m);
  });
}

function updateNotebookCount() {
  $('observation-count').textContent = records.length;
  for (const id of ['export-button', 'notebook-export']) {
    $(id).disabled = records.length === 0 || state.hideAnswers;
    $(id).title = state.hideAnswers ? 'Reveal calculated answers to export measurements.' : records.length ? 'Download saved observations' : 'Record an observation first';
  }
  $('clear-notebook').disabled = !records.length;
}
$('record-button').addEventListener('click', () => {
  const result = solveMirror(state), projection = screenProjection(state, result);
  records.push(makeObservation(state, result, projection, $('observation-note').value));
  if (records.length > MAX_RECORDS) records.shift();
  $('observation-note').value = ''; save(); updateNotebookCount();
  toast(`Observation ${records.length} recorded in your notebook.`);
});
$('observation-note').addEventListener('keydown', event => { if (event.key === 'Enter') $('record-button').click(); });
function renderNotebook() {
  const container = $('notebook-table'); container.replaceChildren();
  if (!records.length) { const empty = document.createElement('p'); empty.textContent = 'Your notebook is ready. Record an observation to begin.'; container.append(empty); return; }
  const table = document.createElement('table');
  const caption = table.createCaption(); caption.textContent = `${records.length} observations · Signed distances in centimetres. Plane-mirror u and v are normal distances.`;
  const head = table.createTHead().insertRow();
  for (const label of ['Time', 'Mirror', 'u (cm)', 'v (cm)', 'm', 'Screen x (cm)', 'Note']) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th); }
  const body = table.createTBody();
  for (const record of records) {
    const row = body.insertRow();
    const date = new Date(record.time);
    const values = [Number.isNaN(date.getTime()) ? 'Saved observation' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), titleCase(record.mirror),
      typeof record.normal_u_cm === 'number' ? fmt(record.normal_u_cm) : '—', state.hideAnswers ? 'Hidden' : record.image_cm === 'infinity' ? '∞' : fmt(Number(record.image_cm)),
      state.hideAnswers ? 'Hidden' : typeof record.magnification === 'number' ? signed(record.magnification) : '—', typeof record.screen_cm === 'number' ? fmt(record.screen_cm) : '—', record.note];
    values.forEach((value, index) => { const cell = row.insertCell(); cell.textContent = value; if (index === values.length - 1) cell.className = 'note-cell'; });
  }
  container.append(table);
}
function exportNotebook() {
  if (!records.length || state.hideAnswers) return;
  const url = URL.createObjectURL(new Blob([observationsCSV(records)], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `light-atelier-observations-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('export-button').addEventListener('click', exportNotebook); $('notebook-export').addEventListener('click', exportNotebook);
$('clear-notebook').addEventListener('click', () => { $('clear-confirm').hidden = false; $('confirm-clear').focus(); });
$('cancel-clear').addEventListener('click', () => { $('clear-confirm').hidden = true; $('clear-notebook').focus(); });
$('confirm-clear').addEventListener('click', () => { records = []; save(); updateNotebookCount(); renderNotebook(); $('clear-confirm').hidden = true; toast('Notebook cleared.'); });

for (const [buttonId, dialogId] of [['help-button', 'help-dialog'], ['notebook-button', 'notebook-dialog'], ['model-button', 'model-dialog']]) {
  $(buttonId).addEventListener('click', () => { if (dialogId === 'notebook-dialog') renderNotebook(); $(dialogId).showModal(); });
}
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
}));
$('print-button').addEventListener('click', () => window.print());
$('share-button').addEventListener('click', () => {
  const url = new URL(location.href), params = new URLSearchParams();
  for (const [short, key] of Object.entries({ mirror: 'mirror', d: 'distance', f: 'focalLength', h: 'height', s: 'screen', a: 'aperture', t: 'tilt', grade: 'grade', view: 'view' })) params.set(short, state[key]);
  url.hash = params.toString(); $('share-url').value = url.href; $('share-dialog').showModal();
});
$('copy-share').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('share-url').value); toast('Setup link copied.'); }
  catch { $('share-url').focus(); $('share-url').select(); toast('Link selected. Use your browser’s copy command to copy it.'); }
});

buildTasks(); render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      $('offline-status').textContent = 'Offline caching is ready. After this first visit, the lab can reopen without a network connection.';
    }).catch(() => {
      $('offline-status').textContent = 'All assets are bundled locally. Offline reopening is unavailable in this browser; an offline local HTTP server still works.';
    });
  });
}
