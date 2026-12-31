const GLASS_CATALOG = {
  nsf11: {
    label: 'N-SF11',
    b1: 1.73759695,
    b2: 0.313747346,
    b3: 1.89878101,
    c1: 0.013188707,
    c2: 0.0623068142,
    c3: 155.23629
  },
  nbk7: {
    label: 'N-BK7',
    b1: 1.03961212,
    b2: 0.231792344,
    b3: 1.01046945,
    c1: 0.00600069867,
    c2: 0.0200179144,
    c3: 103.560653
  }
};

function sellmeierIndex(glassKey, nm) {
  const g = GLASS_CATALOG[glassKey] || GLASS_CATALOG.nsf11;
  const l2 = (nm * 0.001) * (nm * 0.001);
  const n2 = 1
    + (g.b1 * l2) / (l2 - g.c1)
    + (g.b2 * l2) / (l2 - g.c2)
    + (g.b3 * l2) / (l2 - g.c3);
  return Math.sqrt(Math.max(1, n2));
}

function wavelengthToHex(nm) {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 440) {
    r = -(nm - 440) / 60;
    b = 1;
  } else if (nm < 490) {
    g = (nm - 440) / 50;
    b = 1;
  } else if (nm < 510) {
    g = 1;
    b = -(nm - 510) / 20;
  } else if (nm < 580) {
    r = (nm - 510) / 70;
    g = 1;
  } else if (nm < 645) {
    r = 1;
    g = -(nm - 645) / 65;
  } else {
    r = 1;
  }

  let att = 1;
  if (nm < 430) att = 0.65 + 0.35 * ((nm - 400) / 30);
  else if (nm > 640) att = 0.65 + 0.35 * ((700 - nm) / 60);

  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v * att * 255))).toString(16).padStart(2, '0');
  return '#' + toHex(r) + toHex(g) + toHex(b);
}

// Weights balance the 7 additive bands so the incident beam reads neutral white
const SPECTRUM = [
  { nm: 640, weight: 0.44 },
  { nm: 600, weight: 0.30 },
  { nm: 570, weight: 0.26 },
  { nm: 532, weight: 0.25 },
  { nm: 495, weight: 0.33 },
  { nm: 460, weight: 0.40 },
  { nm: 420, weight: 0.56 }
].map((b) => ({
  nm: b.nm,
  weight: b.weight,
  color: wavelengthToHex(b.nm)
}));

const SINGLE_LASER = [
  { nm: 532, weight: 0.94, color: wavelengthToHex(532) }
];

const EPS = 1e-4;
const NUDGE = 4e-4;
const MAX_BOUNCES = 16;
const MAX_FRESNEL_DEPTH = 3;
const MAX_SEGMENTS = 1800;
const MAX_RAY_LEN = 2600;
const MIRROR_REFLECT = 0.94;

function getPrismVerts(obj) {
  const r = obj.size || 82;
  const verts = new Array(3);
  for (let i = 0; i < 3; i++) {
    const a = obj.angle - Math.PI / 2 + (i * Math.PI * 2) / 3;
    verts[i] = { x: obj.x + Math.cos(a) * r, y: obj.y + Math.sin(a) * r };
  }
  return verts;
}

function getSegmentData(obj) {
  const half = (obj.length || 130) * 0.5;
  const ux = Math.cos(obj.angle);
  const uy = Math.sin(obj.angle);
  return {
    ax: obj.x - ux * half,
    ay: obj.y - uy * half,
    bx: obj.x + ux * half,
    by: obj.y + uy * half,
    fx: -uy,
    fy: ux
  };
}

function getLensArcs(obj) {
  const h = (obj.height || 144) * 0.5;
  const R = obj.radius || 175;
  const d = Math.sqrt(Math.max(1, R * R - h * h));
  const ux = Math.cos(obj.angle);
  const uy = Math.sin(obj.angle);
  return {
    R,
    h,
    c1x: obj.x - ux * d,
    c1y: obj.y - uy * d,
    c2x: obj.x + ux * d,
    c2y: obj.y + uy * d
  };
}

function pointInPrism(px, py, obj) {
  const v = getPrismVerts(obj);
  let pos = false;
  let neg = false;
  for (let i = 0; i < 3; i++) {
    const a = v[i];
    const b = v[(i + 1) % 3];
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (cross > 0) pos = true;
    else if (cross < 0) neg = true;
    if (pos && neg) return false;
  }
  return true;
}

function pointInLens(px, py, obj) {
  const arcs = getLensArcs(obj);
  return Math.hypot(px - arcs.c1x, py - arcs.c1y) <= arcs.R
    && Math.hypot(px - arcs.c2x, py - arcs.c2y) <= arcs.R;
}

function isInsideGlass(px, py, obj) {
  if (obj.type === 'prism') return pointInPrism(px, py, obj);
  if (obj.type === 'lens') return pointInLens(px, py, obj);
  return false;
}

function considerSegment(ox, oy, dx, dy, ax, ay, bx, by, obj, fx, fy, best) {
  const sx = bx - ax;
  const sy = by - ay;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-9) return;
  const qpx = ax - ox;
  const qpy = ay - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  if (t <= EPS || t >= best.t) return;
  const u = (qpx * dy - qpy * dx) / denom;
  if (u < 0 || u > 1) return;
  const len = Math.hypot(sx, sy) || 1;
  best.t = t;
  best.x = ox + dx * t;
  best.y = oy + dy * t;
  best.nx = -sy / len;
  best.ny = sx / len;
  best.fx = fx;
  best.fy = fy;
  best.obj = obj;
}

function considerArc(ox, oy, dx, dy, cx, cy, R, ocx, ocy, obj, best) {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - R * R;
  const disc = b * b - 4 * c;
  if (disc < 0) return;
  const sq = Math.sqrt(disc);

  const t1 = (-b - sq) * 0.5;
  if (t1 > EPS && t1 < best.t) {
    const hx = ox + dx * t1;
    const hy = oy + dy * t1;
    if (Math.hypot(hx - ocx, hy - ocy) <= R + 0.5) {
      best.t = t1;
      best.x = hx;
      best.y = hy;
      best.nx = (hx - cx) / R;
      best.ny = (hy - cy) / R;
      best.obj = obj;
    }
  }

  const t2 = (-b + sq) * 0.5;
  if (t2 > EPS && t2 < best.t) {
    const hx = ox + dx * t2;
    const hy = oy + dy * t2;
    if (Math.hypot(hx - ocx, hy - ocy) <= R + 0.5) {
      best.t = t2;
      best.x = hx;
      best.y = hy;
      best.nx = (hx - cx) / R;
      best.ny = (hy - cy) / R;
      best.obj = obj;
    }
  }
}

function findClosestHit(ox, oy, dx, dy, objects, best) {
  best.t = Infinity;
  best.obj = null;

  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i];
    if (obj.type === 'mirror' || obj.type === 'splitter') {
      const seg = getSegmentData(obj);
      considerSegment(ox, oy, dx, dy, seg.ax, seg.ay, seg.bx, seg.by, obj, seg.fx, seg.fy, best);
    } else if (obj.type === 'prism') {
      const v = getPrismVerts(obj);
      for (let e = 0; e < 3; e++) {
        const a = v[e];
        const b = v[(e + 1) % 3];
        considerSegment(ox, oy, dx, dy, a.x, a.y, b.x, b.y, obj, 0, 0, best);
      }
    } else if (obj.type === 'lens') {
      const arcs = getLensArcs(obj);
      considerArc(ox, oy, dx, dy, arcs.c1x, arcs.c1y, arcs.R, arcs.c2x, arcs.c2y, obj, best);
      considerArc(ox, oy, dx, dy, arcs.c2x, arcs.c2y, arcs.R, arcs.c1x, arcs.c1y, obj, best);
    }
  }

  return best.obj !== null;
}

function traceAllRays(emitter, objects, whiteMode, spreadMode) {
  const bands = whiteMode ? SPECTRUM : SINGLE_LASER;
  const offsets = spreadMode === 'parallel'
    ? [-24, -12, 0, 12, 24]
    : (spreadMode === 'fan' ? [-0.12, -0.06, 0, 0.06, 0.12] : [0]);

  const segments = [];
  const hits = [];
  const queue = [];
  const hit = { t: Infinity, x: 0, y: 0, nx: 0, ny: 0, fx: 0, fy: 0, obj: null };

  const ux = Math.cos(emitter.angle);
  const uy = Math.sin(emitter.angle);
  const px = -uy;
  const py = ux;

  for (let o = 0; o < offsets.length; o++) {
    let ox = emitter.x + ux * 19;
    let oy = emitter.y + uy * 19;
    let ang = emitter.angle;

    if (spreadMode === 'parallel') {
      ox += px * offsets[o];
      oy += py * offsets[o];
    } else if (spreadMode === 'fan') {
      ang += offsets[o];
    }

    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const startStack = [];
    for (let i = 0; i < objects.length; i++) {
      if (isInsideGlass(ox, oy, objects[i])) startStack.push(objects[i]);
    }

    for (let b = 0; b < bands.length; b++) {
      queue.push({
        ox,
        oy,
        dx,
        dy,
        band: bands[b],
        intensity: bands[b].weight,
        depth: 0,
        stack: startStack
      });
    }
  }

  // BFS queue ensures every primary beam renders before deep bounces hit MAX_SEGMENTS
  let head = 0;
  while (head < queue.length && segments.length < MAX_SEGMENTS) {
    const r = queue[head++];
    if (r.depth >= MAX_BOUNCES || r.intensity < 0.03) continue;

    if (!findClosestHit(r.ox, r.oy, r.dx, r.dy, objects, hit)) {
      segments.push({
        x1: r.ox,
        y1: r.oy,
        x2: r.ox + r.dx * MAX_RAY_LEN,
        y2: r.oy + r.dy * MAX_RAY_LEN,
        color: r.band.color,
        intensity: r.intensity
      });
      continue;
    }

    segments.push({
      x1: r.ox,
      y1: r.oy,
      x2: hit.x,
      y2: hit.y,
      color: r.band.color,
      intensity: r.intensity
    });

    if (hits.length < 320 && r.depth < 6) {
      hits.push({ x: hit.x, y: hit.y, color: r.band.color, intensity: r.intensity });
    }

    let nx = hit.nx;
    let ny = hit.ny;
    let dot = r.dx * nx + r.dy * ny;
    if (dot > 0) {
      nx = -nx;
      ny = -ny;
      dot = -dot;
    }

    const obj = hit.obj;
    if (obj.type === 'mirror') {
      // Matte painted back absorbs incident light; silvered front reflects
      if (r.dx * hit.fx + r.dy * hit.fy >= 0) continue;
      queue.push({
        ox: hit.x + nx * NUDGE,
        oy: hit.y + ny * NUDGE,
        dx: r.dx - 2 * dot * nx,
        dy: r.dy - 2 * dot * ny,
        band: r.band,
        intensity: r.intensity * MIRROR_REFLECT,
        depth: r.depth + 1,
        stack: r.stack
      });
    } else if (obj.type === 'splitter') {
      queue.push({
        ox: hit.x + nx * NUDGE,
        oy: hit.y + ny * NUDGE,
        dx: r.dx - 2 * dot * nx,
        dy: r.dy - 2 * dot * ny,
        band: r.band,
        intensity: r.intensity * 0.5,
        depth: r.depth + 1,
        stack: r.stack
      });
      queue.push({
        ox: hit.x - nx * NUDGE,
        oy: hit.y - ny * NUDGE,
        dx: r.dx,
        dy: r.dy,
        band: r.band,
        intensity: r.intensity * 0.5,
        depth: r.depth + 1,
        stack: r.stack
      });
    } else {
      const topGlass = r.stack.length ? r.stack[r.stack.length - 1] : null;
      const n1 = topGlass ? sellmeierIndex(topGlass.glass, r.band.nm) : 1.0;

      const idxInStack = r.stack.indexOf(obj);
      const nextStack = idxInStack >= 0
        ? r.stack.slice(0, idxInStack).concat(r.stack.slice(idxInStack + 1))
        : r.stack.concat(obj);
      const nextTop = nextStack.length ? nextStack[nextStack.length - 1] : null;
      const n2 = nextTop ? sellmeierIndex(nextTop.glass, r.band.nm) : 1.0;

      const eta = n1 / n2;
      const cosI = -dot;
      const r0 = ((n1 - n2) / (n1 + n2)) * ((n1 - n2) / (n1 + n2));
      const oneMinus = 1 - cosI;
      const refl = r0 + (1 - r0) * (oneMinus * oneMinus * oneMinus * oneMinus * oneMinus);
      const k = 1 - eta * eta * (1 - cosI * cosI);

      if (k < 0) {
        queue.push({
          ox: hit.x + nx * NUDGE,
          oy: hit.y + ny * NUDGE,
          dx: r.dx - 2 * dot * nx,
          dy: r.dy - 2 * dot * ny,
          band: r.band,
          intensity: r.intensity * 0.96,
          depth: r.depth + 1,
          stack: r.stack
        });
      } else {
        const tx = eta * r.dx + (eta * cosI - Math.sqrt(k)) * nx;
        const ty = eta * r.dy + (eta * cosI - Math.sqrt(k)) * ny;
        const tlen = Math.hypot(tx, ty) || 1;
        queue.push({
          ox: hit.x - nx * NUDGE,
          oy: hit.y - ny * NUDGE,
          dx: tx / tlen,
          dy: ty / tlen,
          band: r.band,
          intensity: r.intensity * (1 - refl),
          depth: r.depth + 1,
          stack: nextStack
        });
        if (r.depth < MAX_FRESNEL_DEPTH && refl * r.intensity >= 0.035) {
          queue.push({
            ox: hit.x + nx * NUDGE,
            oy: hit.y + ny * NUDGE,
            dx: r.dx - 2 * dot * nx,
            dy: r.dy - 2 * dot * ny,
            band: r.band,
            intensity: r.intensity * refl,
            depth: r.depth + 1,
            stack: r.stack
          });
        }
      }
    }
  }

  return { segments, hits, beamCount: offsets.length };
}