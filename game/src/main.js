// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between six screens: title, track overview, countdown, race,
// paused and results.
//
// ?seed=N fixes the whole game. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?selftest=1 runs a scripted session through every screen and reports
// PASS/FAIL in #status and document.title.
import { STEP, TOTAL_LAPS } from './config.js';
import { createRandom } from './random.js';
import { createGame, readBestLap, resetGame, saveBestLap, setVenue, stepGame } from './game.js';
import { ACTION_CODEX, ACTION_CONFIRM, ACTION_ITEM, ACTION_PAUSE, ACTION_SKILL, ACTION_TAB_NEXT, ACTION_TAB_PREV, createInput } from './input.js';
import { activateSkill, useItem } from './systems.js';
import { createAudio } from './audio.js';
import { toggleView, setView, VIEW_CHASE } from './chase.js';
import { cutinSpec, triggerCutin } from './cutins.js';
import { createRenderer, CODEX_TABS, SCREEN_CODEX, SCREEN_COUNTDOWN, SCREEN_GRID, SCREEN_OVERVIEW, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, SCREEN_TRACKS } from './render.js';
import { stageShot } from './shots.js';
import { teleportCarToDistance } from './race.js';
import { VENUES } from './venues.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Countdown: 3-2-1-GO, 0.9 s a light. */
const COUNTDOWN_MS = 3600;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest');
const shotVenue = params.get('venue');
const shotView = params.get('view');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(seed);
const renderer = createRenderer(canvas, game, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

// Runtime errors are collected for the scripted self-test (and visible in #status).
window.__gameErrors = [];
window.addEventListener('error', (event) => {
  window.__gameErrors.push(String(event.message || event.error || 'error'));
});
window.addEventListener('unhandledrejection', (event) => {
  window.__gameErrors.push(String(event.reason || 'rejection'));
});

let screen = SCREEN_TITLE;
let codexTab = 0;
let trackSelectIndex = VENUES.findIndex((v) => v.id === game.venue.id);
let countdownMs = 0;
let countdownLabel = '';
let countdownAgeMs = 0;
let bannerText = '';
let bannerUntilMs = 0;
let bannerDirector = false;
let finalLapAnnounced = false;
let prevPosition = 8;
let accumulator = 0;
let last = performance.now();

// Screen readers (and anyone watching the page's text) hear the screen changes.
function announce(message) {
  status.textContent = message;
}

function backToTitle() {
  resetGame(game);
  game.bestLapMs = readBestLap(game.venue.id);
  screen = SCREEN_TITLE;
  audio.idle();
  announce('Neon Harbor GP. Press Enter or click to race.');
}

function startCountdown() {
  resetGame(game);
  finalLapAnnounced = false;
  prevPosition = 8;
  bannerText = '';
  bannerDirector = false;
  countdownMs = COUNTDOWN_MS;
  countdownLabel = '3';
  countdownAgeMs = 0;
  screen = SCREEN_COUNTDOWN;
  audio.countBeep(false);
  announce('Countdown. Three, two, one, go.');
}

/** The race director announces tonight's race variable as the lights go out. */
function announceEvent() {
  const event = game.event;
  bannerText = event.type === 'rain'
    ? 'HARBOUR RAIN FROM LAP 2'
    : event.type === 'wind'
      ? 'QUAY WIND TONIGHT'
      : 'CLEAR NIGHT — FASTEST LAPS';
  bannerDirector = true;
  bannerUntilMs = performance.now() + 3500;
  // The director's portrait cut-in announces the variable with her focused face.
  triggerCutin(game.cutins, cutinSpec('event', 0, event.type), game.race.clockMs);
  announce(`Race control: ${event.name}. ${event.short}`);
}

function finishRace() {
  screen = SCREEN_RESULTS;
  if (game.player.bestLapMs > 0 && (game.bestLapMs === 0 || game.player.bestLapMs < game.bestLapMs)) {
    game.bestLapMs = game.player.bestLapMs;
    saveBestLap(game.bestLapMs, game.venue.id);
  }
  audio.idle();
  audio.fanfare();
  announce(`Race complete. You finished ${game.player.position} of ${game.cars.length}.`);
}

function updateCamera(dt) {
  const player = game.player;
  const tx = player.x + player.vx * 0.14;
  const ty = player.y + player.vy * 0.14;
  const k = 1 - Math.exp(-4 * dt);
  game.camera.x += (tx - game.camera.x) * k;
  game.camera.y += (ty - game.camera.y) * k;
  game.camera.x = Math.max(465, Math.min(2135, game.camera.x));
  game.camera.y = Math.max(218, Math.min(1582, game.camera.y));
  // Speed-based zoom-out: high speed reads faster, eased so it never jumps.
  const speedFactor = Math.min(1, Math.max(0, player.speedKmh / 260));
  const targetZoom = 0.85 - 0.12 * speedFactor;
  const zk = 1 - Math.exp(-2 * dt);
  game.camera.zoom += (targetZoom - game.camera.zoom) * zk;
}

function handleActions() {
  const input = game.input;
  const actions = input.takeActions();
  if (actions & ACTION_CONFIRM) audio.ensure();
  if (screen === SCREEN_TITLE && (actions & ACTION_CONFIRM)) {
    trackSelectIndex = VENUES.findIndex((v) => v.id === game.venue.id);
    screen = SCREEN_TRACKS;
    announce('Choose your venue. Three circuits, one coast. Arrow keys choose, Enter races here.');
  } else if (screen === SCREEN_TITLE && (actions & ACTION_CODEX)) {
    codexTab = 0;
    screen = SCREEN_CODEX;
    announce('Paddock codex. Teams and drivers, race queens, the circuit. Arrow keys switch tabs.');
  } else if (screen === SCREEN_TRACKS && (actions & ACTION_TAB_NEXT)) {
    trackSelectIndex = (trackSelectIndex + 1) % VENUES.length;
  } else if (screen === SCREEN_TRACKS && (actions & ACTION_TAB_PREV)) {
    trackSelectIndex = (trackSelectIndex + VENUES.length - 1) % VENUES.length;
  } else if (screen === SCREEN_TRACKS && (actions & ACTION_CONFIRM)) {
    setVenue(game, VENUES[trackSelectIndex].id);
    screen = SCREEN_OVERVIEW;
    announce(`Track overview. ${game.venue.name}, three laps, eight cars. Press Enter to see the grid.`);
  } else if (screen === SCREEN_TRACKS && (actions & ACTION_PAUSE)) {
    screen = SCREEN_TITLE;
    announce('Neon Harbor GP. Press Enter or click to race.');
  } else if (screen === SCREEN_CODEX && (actions & ACTION_TAB_NEXT)) {
    codexTab = (codexTab + 1) % CODEX_TABS.length;
  } else if (screen === SCREEN_CODEX && (actions & ACTION_TAB_PREV)) {
    codexTab = (codexTab + CODEX_TABS.length - 1) % CODEX_TABS.length;
  } else if (screen === SCREEN_CODEX && (actions & (ACTION_CONFIRM | ACTION_PAUSE))) {
    screen = SCREEN_TITLE;
    announce('Neon Harbor GP. Press Enter or click to race.');
  } else if (screen === SCREEN_OVERVIEW && (actions & ACTION_CONFIRM)) {
    resetGame(game);
    screen = SCREEN_GRID;
    announce('The grid. Eight cars, the Harbour Lights presenting. Press Enter for lights out.');
  } else if (screen === SCREEN_GRID && (actions & ACTION_CONFIRM)) {
    startCountdown();
  } else if (screen === SCREEN_RACE && (actions & ACTION_PAUSE)) {
    screen = SCREEN_PAUSED;
    audio.idle();
    announce('Paused.');
  } else if (screen === SCREEN_RACE && (actions & ACTION_SKILL)) {
    activateSkill(game, game.player);
  } else if (screen === SCREEN_RACE && (actions & ACTION_ITEM)) {
    useItem(game, game.player);
  } else if ((screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN) && (actions & ACTION_CODEX)) {
    // C in a race toggles the camera between top-down and the chase view (on the
    // title screen the same key opens the codex instead — see above).
    const view = toggleView(game);
    announce(view === VIEW_CHASE ? 'Chase camera. Press C for the top-down view.' : 'Top-down camera. Press C for the chase view.');
  } else if (screen === SCREEN_PAUSED && (actions & ACTION_PAUSE)) {
    screen = SCREEN_RACE;
    announce('Racing.');
  } else if (screen === SCREEN_PAUSED && (actions & ACTION_CONFIRM)) {
    backToTitle();
  } else if (screen === SCREEN_RESULTS && (actions & ACTION_CONFIRM)) {
    backToTitle();
  }
}

function stepRace(dt) {
  stepGame(game, game.input.driving(), dt);
  updateCamera(dt);
  const player = game.player;
  // An overtake into the top 3 fires the player's cut-in (confident face, signature line).
  if (player.position <= 3 && prevPosition > 3) {
    triggerCutin(game.cutins, cutinSpec('overtake', 0), game.race.clockMs);
  }
  prevPosition = player.position;
  if (player.lapsDone === TOTAL_LAPS - 1 && !player.finished && !finalLapAnnounced) {
    finalLapAnnounced = true;
    bannerText = 'FINAL LAP';
    bannerDirector = false;
    bannerUntilMs = performance.now() + 2500;
    triggerCutin(game.cutins, cutinSpec('finalLap', 0), game.race.clockMs);
  }
  if (game.race.over) finishRace();
}

function frame(now) {
  requestAnimationFrame(frame);
  window.__frameCount = (window.__frameCount || 0) + 1;
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  handleActions();
  // Impact sounds, queued by the contact layer during the race step: thuds and
  // scrapes from clashes, whooshes from near misses. Drained once a frame.
  for (const ev of game.fx.audio.splice(0)) {
    if (ev.type === 'thud') audio.thud(ev.force ?? 0.5);
    else if (ev.type === 'scrape') audio.scrape();
    else if (ev.type === 'whoosh') audio.whoosh();
  }
  if (screen === SCREEN_COUNTDOWN) {
    countdownMs -= dt * 1000;
    countdownAgeMs += dt * 1000;
    const label = countdownMs > 2700 ? '3' : countdownMs > 1800 ? '2' : countdownMs > 900 ? '1' : 'GO!';
    if (label !== countdownLabel) {
      countdownLabel = label;
      countdownAgeMs = 0;
      audio.countBeep(label === 'GO!');
    }
    if (countdownMs <= 0) {
      screen = SCREEN_RACE;
      announceEvent();
      announce('Go! Three laps.');
    }
    updateCamera(dt);
  } else if (screen === SCREEN_RACE) {
    // A hard shunt freezes the race for a beat (hit-stop): the frame holds while
    // the impact lands, then the race resumes.
    if (game.fx.hitStop > 0) {
      game.fx.hitStop -= dt;
    } else {
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_RACE) {
        stepRace(STEP);
        accumulator -= STEP;
      }
    }
    const player = game.player;
    audio.setEngine(Math.min(1, player.speedKmh / 260), player.drifting, player.boosting);
  } else {
    accumulator = 0;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVERVIEW) audio.idle();
  }
  renderer.draw({
    game,
    screen,
    nowMs: now,
    codexTab,
    trackSelectIndex,
    countdownText: screen === SCREEN_COUNTDOWN ? countdownLabel : '',
    countdownAgeMs,
    bannerText,
    bannerDirector,
    bannerUntilMs,
  });
}

function runShot(name) {
  const scene = stageShot(name, game, { venue: shotVenue || undefined, view: shotView || undefined });
  if (scene.venue) setVenue(game, scene.venue);
  if (scene.bestMs) game.bestLapMs = scene.bestMs;
  if (scene.view) setView(game, scene.view);
  if (scene.trackSelectIndex !== undefined) trackSelectIndex = scene.trackSelectIndex;
  // A staged cut-in is already slid in: the wall clock barely moves between staging
  // and the two paints, so a live slide would leave it off-screen in the shot.
  if (scene.cutin) triggerCutin(game.cutins, cutinSpec(scene.cutin.kind, scene.cutin.driverIndex), game.race.clockMs, { instant: true });
  screen = scene.screen;
  codexTab = scene.codexTab ?? 0;
  // The live loop's camera follow never runs in shot mode, so snap the camera to the
  // player here — otherwise a staged race frame shows empty track where the cars were.
  // The start shot is framed a little tighter so the pack reads at thumbnail size.
  game.camera.x = game.player.x + game.player.vx * 0.14;
  game.camera.y = game.player.y + game.player.vy * 0.14;
  const zoom = name === 'start' ? 1.05 : 0.85;
  let painted = 0;
  function paint() {
    renderer.draw({
      game,
      screen,
      nowMs: performance.now(),
      codexTab,
      trackSelectIndex,
      countdownText: '',
      countdownAgeMs: 0,
      bannerText: '',
      bannerDirector: false,
      bannerUntilMs: 0,
      zoom,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      document.title = window.__gameErrors.length > 0 ? `SHOT ERRORS: ${window.__gameErrors.join('; ')}` : 'SHOT READY';
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  game.input = createInput(canvas);
  resetGame(game);
  announce('Neon Harbor GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

// A small debug hook for the scripted self-test (and nobody else): the game object, the
// current screen, key injection and a jump to the final straight.
function dispatchKey(code, type = 'keydown') {
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
}
window.__neonHarbor = {
  game,
  getScreen: () => screen,
  getView: () => game.view,
  getVenue: () => game.venue.id,
  setVenueById(id) {
    setVenue(game, id);
    trackSelectIndex = VENUES.findIndex((v) => v.id === game.venue.id);
    return game.venue.id;
  },
  dispatchKey,
  forceFinish() {
    teleportCarToDistance(game.race, game.player, game.track.totalLength * TOTAL_LAPS - 120);
  },
};

// Leaving the tab pauses a running game rather than letting rivals race unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === SCREEN_RACE) {
    screen = SCREEN_PAUSED;
    audio.idle();
    announce('Paused.');
  }
});

if (shot) runShot(shot);
else {
  runGame();
  if (selftest) {
    import('../tests/selftest.js').then((m) => m.runSelfTest(window.__neonHarbor)).catch((err) => {
      window.__gameErrors.push(String(err));
      status.textContent = 'SELFTEST ERROR ' + String(err);
      document.title = 'SELFTEST ERROR';
    });
  }
}
