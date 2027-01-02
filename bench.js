const canvas = document.getElementById('bench');
const ctx = canvas.getContext('2d');
const gridCanvas = document.createElement('canvas');
const gridCtx = gridCanvas.getContext('2d');

const RAIL_H = 40;
const HANDLE_DIST = 54;

const view = {
  w: window.innerWidth,
  h: Math.max(200, window.innerHeight - RAIL_H),
  dpr: 1
};

function buildTableCache() {
  gridCanvas.width = Math.round(view.w * view.dpr);
  gridCanvas.height = Math.round(view.h * view.dpr);
  gridCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

  gridCtx.fillStyle = '#0b0d0c';
  gridCtx.fillRect(0, 0, view.w, view.h);

  const step = 36;
  gridCtx.fillStyle = '#1b201d';
  for (let x = step; x < view.w; x += step) {
    for (let y = step; y < view.h; y += step) {
      gridCtx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

function resizeBench() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = Math.max(200, window.innerHeight - RAIL_H);
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  buildTableCache();
}

function getHandlePos(target) {
  const dist = target.type === 'prism' ? (target.size || 82) * 0.72 + 24 : HANDLE_DIST;
  return {
    x: target.x + Math.cos(target.angle) * dist,
    y: target.y + Math.sin(target.angle) * dist
  };
}

function drawRotateHandle(target) {
  const h = getHandlePos(target);
  ctx.save();
  ctx.strokeStyle = 'rgba(228, 230, 225, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(target.x, target.y);
  ctx.lineTo(h.x, h.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#0b0d0c';
  ctx.strokeStyle = '#e4e6e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e4e6e1';
  ctx.beginPath();
  ctx.arc(target.x, target.y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEmitter(emitter, isSelected) {
  ctx.save();
  ctx.translate(emitter.x, emitter.y);
  ctx.rotate(emitter.angle);

  ctx.fillStyle = '#181c1a';
  ctx.strokeStyle = isSelected ? '#e4e6e1' : '#4a5550';
  ctx.lineWidth = isSelected ? 1.8 : 1.3;
  ctx.fillRect(-20, -11, 34, 22);
  ctx.strokeRect(-20, -11, 34, 22);

  ctx.fillStyle = '#cfd4cd';
  ctx.fillRect(14, -4, 5, 8);

  ctx.fillStyle = '#50ff00';
  ctx.fillRect(-13, -2, 4, 4);
  ctx.restore();

  if (isSelected) drawRotateHandle(emitter);
}

function drawObject(obj, isSelected) {
  const strokeCol = isSelected ? '#e4e6e1' : '#73827a';

  if (obj.type === 'prism') {
    const v = getPrismVerts(obj);
    ctx.beginPath();
    ctx.moveTo(v[0].x, v[0].y);
    ctx.lineTo(v[1].x, v[1].y);
    ctx.lineTo(v[2].x, v[2].y);
    ctx.closePath();
    ctx.fillStyle = obj.glass === 'nbk7'
      ? 'rgba(182, 224, 206, 0.08)'
      : 'rgba(164, 204, 228, 0.11)';
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = isSelected ? 1.8 : 1.3;
    ctx.stroke();
  } else if (obj.type === 'lens') {
    const arcs = getLensArcs(obj);
    const a1 = Math.atan2(obj.y - arcs.c1y, obj.x - arcs.c1x);
    const a2 = Math.atan2(obj.y - arcs.c2y, obj.x - arcs.c2x);
    const halfSpan = Math.asin(Math.min(1, arcs.h / arcs.R));

    ctx.beginPath();
    ctx.arc(arcs.c1x, arcs.c1y, arcs.R, a1 - halfSpan, a1 + halfSpan);
    ctx.arc(arcs.c2x, arcs.c2y, arcs.R, a2 - halfSpan, a2 + halfSpan);
    ctx.closePath();
    ctx.fillStyle = obj.glass === 'nbk7'
      ? 'rgba(182, 224, 206, 0.09)'
      : 'rgba(164, 204, 228, 0.12)';
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = isSelected ? 1.8 : 1.3;
    ctx.stroke();
  } else if (obj.type === 'mirror') {
    const seg = getSegmentData(obj);
    // Backing offset toward -frontNormal so reflective silver faces +frontNormal
    ctx.strokeStyle = '#333b37';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(seg.ax - seg.fx * 2.5, seg.ay - seg.fy * 2.5);
    ctx.lineTo(seg.bx - seg.fx * 2.5, seg.by - seg.fy * 2.5);
    ctx.stroke();

    ctx.strokeStyle = isSelected ? '#ffffff' : '#d2d7d2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(seg.ax, seg.ay);
    ctx.lineTo(seg.bx, seg.by);
    ctx.stroke();
  } else if (obj.type === 'splitter') {
    const seg = getSegmentData(obj);
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = isSelected ? '#ffffff' : '#94b7d6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(seg.ax, seg.ay);
    ctx.lineTo(seg.bx, seg.by);
    ctx.stroke();
    ctx.restore();
  }

  if (isSelected) drawRotateHandle(obj);
}

function drawRays(segments, hits) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = Math.min(1, s.intensity * 0.25);
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();

    ctx.globalAlpha = Math.min(1, s.intensity);
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    ctx.fillStyle = h.color;
    ctx.globalAlpha = Math.min(0.85, h.intensity * 0.65);
    ctx.beginPath();
    ctx.arc(h.x, h.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderBench(state, traceResult) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.drawImage(gridCanvas, 0, 0, view.w, view.h);
  drawRays(traceResult.segments, traceResult.hits);

  for (let i = 0; i < state.objects.length; i++) {
    drawObject(state.objects[i], state.selectedId === state.objects[i].id);
  }
  drawEmitter(state.emitter, state.selectedId === 'emitter');
}