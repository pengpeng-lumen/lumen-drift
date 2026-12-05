// Lumen Drift v2 — keyboard and mouse. Held keys steer the ship; single presses
// (E scan, M map, P pause, R restart, Enter launch, 1/2 event choices, 1-4
// station upgrades) arrive as one-frame flags the main loop consumes.

export function createInput(canvas) {
  const input = {
    left: false, right: false, thrust: false, brake: false,
    scanPressed: false, mapPressed: false, pausePressed: false,
    restartPressed: false, launchPressed: false,
    choicePressed: null, // 0, 1 or 2 while an event panel or draft is open
    upgradePressed: null, // 0..6 while docked at the station (or selling in the market)
    marketPressed: false, // T toggles the station market & rooms panel
    pulsePressed: false, // F fires the one-per-run pulse
    mouseX: 0, mouseY: 0, clickX: null, clickY: null,
  };
  const held = new Set();

  function syncHeld() {
    input.left = held.has('ArrowLeft') || held.has('KeyA');
    input.right = held.has('ArrowRight') || held.has('KeyD');
    input.thrust = held.has('ArrowUp') || held.has('KeyW');
    input.brake = held.has('Space');
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'KeyE') input.scanPressed = true;
    if (event.code === 'KeyM') input.mapPressed = true;
    if (event.code === 'KeyP') input.pausePressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'Enter') input.launchPressed = true;
    if (event.code === 'KeyT') input.marketPressed = true;
    if (event.code === 'KeyF') input.pulsePressed = true;
    if (event.code === 'Digit1') { input.choicePressed = 0; input.upgradePressed = 0; }
    if (event.code === 'Digit2') { input.choicePressed = 1; input.upgradePressed = 1; }
    if (event.code === 'Digit3') { input.choicePressed = 2; input.upgradePressed = 2; }
    if (event.code === 'Digit4') input.upgradePressed = 3;
    if (event.code === 'Digit5') input.upgradePressed = 4;
    if (event.code === 'Digit6') input.upgradePressed = 5;
    if (event.code === 'Digit7') input.upgradePressed = 6;
    syncHeld();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    syncHeld();
  });
  window.addEventListener('blur', () => {
    held.clear();
    syncHeld();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.clickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.launchPressed = true;
  });
  return input;
}

// One-frame flags are consumed by the loop so a single press acts once.
export function consumePresses(input) {
  const pressed = {
    scan: input.scanPressed,
    map: input.mapPressed,
    pause: input.pausePressed,
    restart: input.restartPressed,
    launch: input.launchPressed,
    choice: input.choicePressed,
    upgrade: input.upgradePressed,
    market: input.marketPressed,
    pulse: input.pulsePressed,
  };
  input.scanPressed = false;
  input.mapPressed = false;
  input.pausePressed = false;
  input.restartPressed = false;
  input.launchPressed = false;
  input.choicePressed = null;
  input.upgradePressed = null;
  input.marketPressed = false;
  input.pulsePressed = false;
  return pressed;
}
