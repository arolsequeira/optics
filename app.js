const statsEl = document.getElementById('stats');
const selInfoEl = document.getElementById('sel-info');
const beamModeBtn = document.getElementById('beam-mode-btn');
const spreadBtn = document.getElementById('spread-btn');
const presetSelect = document.getElementById('preset-select');
const clearBtn = document.getElementById('clear-btn');
const addButtons = document.querySelectorAll('[data-add]');

const SPREAD_MODES = ['single', 'parallel', 'fan'];
const SNAP_STEP = Math.PI / 12;

let nextId = 1;
let addCount = 0;

const state = {
  emitter: { x: 160, y: 300, angle: 0 },
  objects: [],
  selectedId: null,
  whiteMode: true,
  spreadMode: 'single',
  dragTarget: null,
  dragMode: null,
  dragOffsetX: 0,
  dragOffsetY: 0,
  dirty: true
};

function makeObject(type, x, y, angle, opts) {
  const id = 'obj_' + (nextId++);
  const cfg = opts || {};
  switch (type) {
    case 'prism':
      return {
        id,
        type,
        x,
        y,
        angle: angle || 0,
        size: cfg.size || 82,
        glass: cfg.glass || 'nsf11'
      };
    case 'lens':
      return {
        id,
        type,
        x,
        y,
        angle: angle || 0,
        height: cfg.height || 144,
        radius: cfg.radius || 175,
        glass: cfg.glass || 'nbk7'
      };
    case 'mirror':
      return {
        id,
        type,
        x,
        y,
        angle: angle || 0,
        length: cfg.length || 136
      };
    case 'splitter':
      return {
        id,
        type,
        x,
        y,
        angle: angle || Math.PI / 4,
        length: cfg.length || 130
      };
    default:
      throw new Error('Unknown optical element: ' + type);
  }
}

function loadPreset(name) {
  const cx = view.w * 0.5;
  const cy = view.h * 0.5;
  const span = Math.min(260, view.w * 0.36);
  const vspan = Math.min(150, view.h * 0.25);

  state.objects = [];
  state.selectedId = null;

  if (name === 'prism') {
    state.emitter = { x: cx - span, y: cy + 12, angle: -0.06 };
    state.whiteMode = true;
    state.spreadMode = 'single';
    state.objects.push(makeObject('prism', cx - span * 0.12, cy, 0.12, { size: Math.min(82, view.w * 0.17), glass: 'nsf11' }));
  } else if (name === 'lens') {
    state.emitter = { x: cx - span, y: cy, angle: 0 };
    state.whiteMode = false;
    state.spreadMode = 'parallel';
    state.objects.push(makeObject('lens', cx - span * 0.18, cy, 0, { glass: 'nbk7' }));
    state.objects.push(makeObject('mirror', cx + span * 0.92, cy, Math.PI * 0.56, { length: 130 }));
  } else if (name === 'cavity') {
    state.emitter = { x: cx - span * 0.95, y: cy - vspan * 0.42, angle: 0.22 };
    state.whiteMode = false;
    state.spreadMode = 'single';
    state.objects.push(makeObject('mirror', cx + span * 0.72, cy + vspan * 0.10, Math.PI * 0.70, { length: Math.min(160, view.w * 0.36) }));
    state.objects.push(makeObject('mirror', cx - span * 0.10, cy + vspan * 0.92, Math.PI * 1.08, { length: Math.min(170, view.w * 0.38) }));
    state.objects.push(makeObject('mirror', cx - span * 0.02, cy - vspan * 0.88, -Math.PI * 0.02, { length: Math.min(170, view.w * 0.38) }));
  } else if (name === 'split') {
    state.emitter = { x: cx - span, y: cy - 28, angle: 0 };
    state.whiteMode = true;
    state.spreadMode = 'single';
    state.objects.push(makeObject('splitter', cx - span * 0.36, cy - 28, Math.PI * 0.25));
    state.objects.push(makeObject('prism', cx + span * 0.44, cy - 22, 0.52, { size: Math.min(78, view.w * 0.16), glass: 'nsf11' }));
    state.objects.push(makeObject('mirror', cx - span * 0.36, cy + vspan * 0.85, 0, { length: 130 }));
  }

  syncButtons();
  state.dirty = true;
}

function syncButtons() {
  beamModeBtn.textContent = state.whiteMode ? 'White' : 'Laser';
  beamModeBtn.classList.toggle('on', state.whiteMode);
  spreadBtn.textContent = state.spreadMode;
  spreadBtn.classList.toggle('on', state.spreadMode !== 'single');
}

function getSelectedTarget() {
  if (state.selectedId === 'emitter') return state.emitter;
  for (let i = 0; i < state.objects.length; i++) {
    if (state.objects[i].id === state.selectedId) return state.objects[i];
  }
  return null;
}

function updateSelectedReadout() {
  const target = getSelectedTarget();
  if (!target) {
    selInfoEl.textContent = '';
    return;
  }
  const deg = Math.round(((target.angle * 180) / Math.PI) % 360);
  const normDeg = deg < 0 ? deg + 360 : deg;
  if (state.selectedId === 'emitter') {
    selInfoEl.textContent = 'source ' + normDeg + ' deg';
  } else if (target.glass) {
    selInfoEl.textContent = target.type + ' ' + GLASS_CATALOG[target.glass].label + ' ' + normDeg + ' deg';
  } else {
    selInfoEl.textContent = target.type + ' ' + normDeg + ' deg';
  }
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function hitTestObject(px, py) {
  const selected = getSelectedTarget();
  if (selected) {
    const h = getHandlePos(selected);
    if (Math.hypot(px - h.x, py - h.y) <= 11) {
      return { id: state.selectedId, target: selected, mode: 'rotate' };
    }
  }

  if (Math.hypot(px - state.emitter.x, py - state.emitter.y) <= 22) {
    return { id: 'emitter', target: state.emitter, mode: 'move' };
  }

  for (let i = state.objects.length - 1; i >= 0; i--) {
    const obj = state.objects[i];
    if (obj.type === 'mirror' || obj.type === 'splitter') {
      const seg = getSegmentData(obj);
      if (distToSegment(px, py, seg.ax, seg.ay, seg.bx, seg.by) <= 12) {
        return { id: obj.id, target: obj, mode: 'move' };
      }
    } else if (isInsideGlass(px, py, obj)) {
      return { id: obj.id, target: obj, mode: 'move' };
    }
  }
  return null;
}

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function endDrag(e) {
  if (!state.dragTarget) return;
  state.dragTarget = null;
  state.dragMode = null;
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
  const pt = pointerPos(e);
  canvas.style.cursor = hitTestObject(pt.x, pt.y) ? 'grab' : 'default';
}

canvas.addEventListener('pointerdown', (e) => {
  const pt = pointerPos(e);
  const hit = hitTestObject(pt.x, pt.y);
  if (hit) {
    state.selectedId = hit.id;
    state.dragTarget = hit.target;
    state.dragMode = hit.mode;
    state.dragOffsetX = pt.x - hit.target.x;
    state.dragOffsetY = pt.y - hit.target.y;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = hit.mode === 'rotate' ? 'crosshair' : 'grabbing';
  } else {
    state.selectedId = null;
    state.dragTarget = null;
    state.dragMode = null;
  }
  state.dirty = true;
});

canvas.addEventListener('pointermove', (e) => {
  const pt = pointerPos(e);
  if (state.dragTarget) {
    if (state.dragMode === 'rotate') {
      let ang = Math.atan2(pt.y - state.dragTarget.y, pt.x - state.dragTarget.x);
      if (e.shiftKey) ang = Math.round(ang / SNAP_STEP) * SNAP_STEP;
      state.dragTarget.angle = ang;
    } else {
      state.dragTarget.x = Math.max(24, Math.min(view.w - 24, pt.x - state.dragOffsetX));
      state.dragTarget.y = Math.max(24, Math.min(view.h - 24, pt.y - state.dragOffsetY));
    }
    state.dirty = true;
  } else {
    const hit = hitTestObject(pt.x, pt.y);
    canvas.style.cursor = hit ? (hit.mode === 'rotate' ? 'crosshair' : 'grab') : 'default';
  }
});

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

canvas.addEventListener('wheel', (e) => {
  const target = getSelectedTarget();
  if (!target) return;
  e.preventDefault();
  const step = e.shiftKey ? 0.015 : 0.055;
  target.angle += (e.deltaY > 0 ? 1 : -1) * step;
  state.dirty = true;
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  const target = getSelectedTarget();
  if (!target) return;

  if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowLeft') {
    e.preventDefault();
    target.angle -= e.shiftKey ? 0.015 : 0.06;
    state.dirty = true;
  } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowRight') {
    e.preventDefault();
    target.angle += e.shiftKey ? 0.015 : 0.06;
    state.dirty = true;
  } else if ((e.key === 'g' || e.key === 'G') && target.glass) {
    target.glass = target.glass === 'nsf11' ? 'nbk7' : 'nsf11';
    state.dirty = true;
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedId !== 'emitter') {
    e.preventDefault();
    state.objects = state.objects.filter((o) => o.id !== state.selectedId);
    state.selectedId = null;
    state.dirty = true;
  }
});

for (let i = 0; i < addButtons.length; i++) {
  addButtons[i].addEventListener('click', () => {
    const type = addButtons[i].dataset.add;
    const step = addCount++ % 5;
    const offset = (step - 2) * 28;
    const obj = makeObject(type, view.w * 0.5 + offset, view.h * 0.5 + (step % 2 ? 22 : -22), 0);
    state.objects.push(obj);
    state.selectedId = obj.id;
    state.dirty = true;
  });
}

beamModeBtn.addEventListener('click', () => {
  state.whiteMode = !state.whiteMode;
  syncButtons();
  state.dirty = true;
});

spreadBtn.addEventListener('click', () => {
  const idx = SPREAD_MODES.indexOf(state.spreadMode);
  state.spreadMode = SPREAD_MODES[(idx + 1) % SPREAD_MODES.length];
  syncButtons();
  state.dirty = true;
});

presetSelect.addEventListener('change', () => {
  loadPreset(presetSelect.value);
  presetSelect.blur();
});

clearBtn.addEventListener('click', () => {
  state.objects = [];
  state.selectedId = null;
  state.dirty = true;
});

window.addEventListener('resize', () => {
  resizeBench();
  state.dirty = true;
});

function tick() {
  if (state.dirty) {
    const res = traceAllRays(state.emitter, state.objects, state.whiteMode, state.spreadMode);
    renderBench(state, res);
    statsEl.textContent = 'beams ' + res.beamCount + ' | segs ' + res.segments.length;
    updateSelectedReadout();
    state.dirty = false;
  }
  requestAnimationFrame(tick);
}

resizeBench();
loadPreset('prism');
requestAnimationFrame(tick);