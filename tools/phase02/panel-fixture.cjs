'use strict';

// Protocol candidate only. One receiver per frame generation, discarded on
// navigation or logout. This module does not install browser event listeners.
function createPanelFixture({ origin, frame, pauseInput, resumeInput, checkAdmission }) {
  if (!frame || !origin || new URL(origin).origin !== origin || origin === 'null')
    throw new TypeError('Expected a frame and an explicit origin');
  const seen = new Set();
  let state = 'idle';
  let panel = null;
  let disposed = false;
  const targets = ['passport', 'wallet', 'pay'];
  const id = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  return {
    async receive(event) {
      if (disposed || state !== 'idle' || event.origin !== origin || event.source !== frame) return false;
      const m = event.data;
      if (!m || typeof m !== 'object' ||
          Object.keys(m).sort().join(',') !== 'from,op,requestId,target,v' ||
          m.v !== 1 || m.from !== 'unity' || m.op !== 'panel.open' ||
          typeof m.requestId !== 'string' || !id.test(m.requestId) || seen.has(m.requestId) ||
          !targets.includes(m.target) || seen.size >= 1024) return false;
      seen.add(m.requestId);
      state = 'checking';
      try {
        if (!(await checkAdmission()) || disposed) { state = 'blocked'; return false; }
        if (!(await pauseInput()) || disposed) { state = 'blocked'; return false; }
        panel = m.target;
        state = 'open';
        return true;
      } catch { state = 'blocked'; return false; }
    },
    async close() {
      if (disposed || state !== 'open') return false;
      panel = null;
      state = 'checking';
      try {
        if (!(await checkAdmission()) || disposed) { state = 'blocked'; return false; }
        if (!(await resumeInput()) || disposed) { state = 'blocked'; return false; }
        state = 'idle';
        return true;
      } catch { state = 'blocked'; return false; }
    },
    dispose() { disposed = true; panel = null; state = 'blocked'; },
    snapshot() { return { state, panel }; },
  };
}
module.exports = { createPanelFixture };
