function traceAllRays(emitter) {
  const dx = Math.cos(emitter.angle);
  const dy = Math.sin(emitter.angle);
  return {
    beamCount: 1,
    hits: [],
    segments: [{
      x1: emitter.x,
      y1: emitter.y,
      x2: emitter.x + dx * 1800,
      y2: emitter.y + dy * 1800,
      color: '#50ff00',
      intensity: 0.9
    }]
  };
}