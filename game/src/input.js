// Lumen Drift v2 — keyboard and mouse. Held keys steer the ship; single presses
// (E scan, M map, P pause, R restart, Enter launch, 1/2 event choices, 1-4
// station upgrades) arrive as one-frame flags the main loop consumes.
import { VIEW_H, VIEW_W, ATTACK_BUTTON } from './config.js';

export function createInput(canvas) {
  const input = {
    left: false, right: false, thrust: false, brake: false,
    fireHeld: false, // v9: hold Shift to fire the ship's gun
    attackHeld: false, // v9: hold the canvas ATTACK button to fire
    scanPressed: false, mapPressed: false, pausePressed: false,
    restartPressed: false, launchPressed: false,
    choicePressed: null, // 0, 1 or 2 while an event panel or draft is open
    upgradePressed: null, // 0..6 while docked at the station (or selling in the market)
    marketPressed: false, // T toggles the station market & rooms panel
    pulsePressed: false, // F fires the one-per-run pulse
    cardsPressed: false, // C toggles the card collection view
    endTurnPressed: false, // X ends an encounter turn
    removePressed: false, // B removes a card at the station card smith
    upgradeCardPressed: false, // N upgrades a card at the station card smith
    fleePressed: false, // 0 flees a card encounter
    mutePressed: false, // U toggles music + sound
    volumePressed: false, // V cycles the volume
    relayPressed: false, // G plants the Chart Relay on a surveyed world
    beaconPressed: false, // J drops a named beacon at the ship
    routePressed: false, // Y cycles power routing ENGINE/SHIELD/SCANNER
    helpPressed: false, // H opens How to Play from the title screen
    escapePressed: false, // Esc closes the tutorial (title screen only)
    techPressed: false, // I opens the tech tree panel
    logbookPressed: false, // L opens the captain's logbook + medals
    formationPressed: false, // O cycles drone formations
    refineryPressed: false, // Q refines at the station
    salvagePressed: false, // Z salvages the nearest wreck
    liveryPressed: false, // K repaints the ship (v7 liveries)
    shipyardPressed: false, // S opens the shipyard at the station (v8)
    mouseX: 0, mouseY: 0, clickX: null, clickY: null,
  };
  const held = new Set();

  function syncHeld() {
    input.left = held.has('ArrowLeft') || held.has('KeyA');
    input.right = held.has('ArrowRight') || held.has('KeyD');
    input.thrust = held.has('ArrowUp') || held.has('KeyW');
    input.brake = held.has('Space');
    input.fireHeld = held.has('ShiftLeft') || held.has('ShiftRight');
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
    if (event.code === 'Space') input.launchPressed = true; // Space also launches from the title (Enter's twin); in play it is just brake, and launch is only consumed on the title
    if (event.code === 'Escape') input.escapePressed = true;
    if (event.code === 'KeyT') input.marketPressed = true;
    if (event.code === 'KeyF') input.pulsePressed = true;
    if (event.code === 'KeyC') input.cardsPressed = true;
    if (event.code === 'KeyX') input.endTurnPressed = true;
    if (event.code === 'KeyB') input.removePressed = true;
    if (event.code === 'KeyN') input.upgradeCardPressed = true;
    if (event.code === 'KeyU') input.mutePressed = true;
    if (event.code === 'KeyV') input.volumePressed = true;
    if (event.code === 'KeyG') input.relayPressed = true;
    if (event.code === 'KeyJ') input.beaconPressed = true;
    if (event.code === 'KeyY') input.routePressed = true;
    if (event.code === 'KeyH') input.helpPressed = true;
    if (event.code === 'KeyI') input.techPressed = true;
    if (event.code === 'KeyL') input.logbookPressed = true;
    if (event.code === 'KeyO') input.formationPressed = true;
    if (event.code === 'KeyQ') input.refineryPressed = true;
    if (event.code === 'KeyZ') input.salvagePressed = true;
    if (event.code === 'KeyK') input.liveryPressed = true;
    if (event.code === 'KeyS') input.shipyardPressed = true; // v8 shipyard
    if (event.code === 'Digit0') input.fleePressed = true;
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
    // v7: the canvas backing store is 2x (2560x1440) for sharper rendering,
    // but all game logic lives in 1280x720 space — scale clicks to VIEW.
    input.mouseX = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * VIEW_H;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((event.clientY - rect.top) / rect.height) * VIEW_H;
    // v9: holding the ATTACK button fires the gun (touch + mouse).
    if (x >= ATTACK_BUTTON.x && x <= ATTACK_BUTTON.x + ATTACK_BUTTON.w
      && y >= ATTACK_BUTTON.y && y <= ATTACK_BUTTON.y + ATTACK_BUTTON.h) {
      input.attackHeld = true;
    }
  });
  const releaseAttack = () => { input.attackHeld = false; };
  canvas.addEventListener('mouseup', releaseAttack);
  canvas.addEventListener('mouseleave', releaseAttack);
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    input.clickY = ((event.clientY - rect.top) / rect.height) * VIEW_H;
    // NOTE (v6.0.1 title-flow fix): a mouse/touch click NEVER sets
    // launchPressed by itself. Clicks are decided by explicit button rects
    // in main.js (START / HOW TO PLAY / BACK). The old behaviour — every
    // click launches — let a finger tap that missed START and hit HOW TO
    // PLAY open the tutorial, and the next tap just closed it, so it took
    // three taps to start the game.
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
    cards: input.cardsPressed,
    endTurn: input.endTurnPressed,
    remove: input.removePressed,
    upgradeCard: input.upgradeCardPressed,
    flee: input.fleePressed,
    mute: input.mutePressed,
    volume: input.volumePressed,
    relay: input.relayPressed,
    beacon: input.beaconPressed,
    route: input.routePressed,
    help: input.helpPressed,
    escape: input.escapePressed,
    tech: input.techPressed,
    logbook: input.logbookPressed,
    formation: input.formationPressed,
    refinery: input.refineryPressed,
    salvage: input.salvagePressed,
    livery: input.liveryPressed,
    shipyard: input.shipyardPressed,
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
  input.cardsPressed = false;
  input.endTurnPressed = false;
  input.removePressed = false;
  input.upgradeCardPressed = false;
  input.fleePressed = false;
  input.mutePressed = false;
  input.volumePressed = false;
  input.relayPressed = false;
  input.beaconPressed = false;
  input.routePressed = false;
  input.helpPressed = false;
  input.escapePressed = false;
  input.techPressed = false;
  input.logbookPressed = false;
  input.formationPressed = false;
  input.refineryPressed = false;
  input.salvagePressed = false;
  input.liveryPressed = false;
  input.shipyardPressed = false;
  return pressed;
}
