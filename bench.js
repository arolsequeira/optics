const canvas = document.getElementById('bench');
const ctx = canvas.getContext('2d');
const view = { w: window.innerWidth, h: window.innerHeight, dpr: 1 };
function resizeBench() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
}
function renderBench(state, res) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#0b0d0c';
  ctx.fillRect(0, 0, view.w, view.h);
  for (let i = 0; i < res.segments.length; i++) {
    const s = res.segments[i];
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
}