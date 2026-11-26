import { clamp } from './math3d.js';

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  let mouseX = 0, mouseY = 0, mouseActive = false;

  const onKeyDown = (e) => {
    const code = e.code;
    keys.add(code);
    if (code === 'KeyF') callbacks.cycleFlaps();
    else if (code === 'KeyC') callbacks.toggleCamera();
    else if (code === 'KeyM') callbacks.toggleDock();
    else if (code === 'KeyP') callbacks.togglePause();
    else if (code === 'KeyR') callbacks.resetMission();
    else if (code === 'Enter') callbacks.startFlight();
    callbacks.onGesture();
  };
  const onMouseMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    mouseX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    mouseY = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', () => { mouseActive = true; callbacks.onGesture(); });
  window.addEventListener('mouseup', () => { mouseActive = false; });

  return {
    sample: () => ({
      pitch: clamp((keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0) + (mouseActive ? -mouseY * 0.85 : 0), -1, 1),
      roll: clamp((keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + (mouseActive ? mouseX * 0.85 : 0), -1, 1),
      yaw: (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0),
      throttleUp: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('ArrowUp'),
      throttleDown: keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('ArrowDown'),
      action: keys.has('Space'),
    }),
  };
}
