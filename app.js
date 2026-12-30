const state = { emitter: { x: 160, y: 300, angle: 0 }, objects: [], dirty: true };
resizeBench();
window.addEventListener('resize', () => { resizeBench(); state.dirty = true; });
function tick() {
  if (state.dirty) {
    renderBench(state, traceAllRays(state.emitter));
    state.dirty = false;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);