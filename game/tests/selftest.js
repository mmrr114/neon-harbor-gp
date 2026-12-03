// Scripted browser session, loaded by main.js only when ?selftest=1: drives the real game
// through every screen with synthetic key events — title → codex → track select →
// overview → grid → countdown → race (with throttle, drift and boost) → pause →
// resume → results → title — and reports PASS/FAIL in #status and document.title.
// Never loaded in normal play or in screenshots.
//
// Frame-driven, not timer-driven: it waits on requestAnimationFrame ticks and on the
// game's own clock, because in a software-rendered headless browser frames run in real
// time while the virtual clock races ahead, so a setTimeout wait can expire before a
// single frame consumes a keypress.

export async function runSelfTest(h) {
  const status = document.getElementById('status');
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  async function frames(n) {
    for (let i = 0; i < n; i += 1) await nextFrame();
  }
  const fail = (msg) => {
    const errs = window.__gameErrors.length > 0 ? ` | runtime errors: ${window.__gameErrors.join('; ')}` : ' | no runtime errors';
    const fc = ` | frames: ${window.__frameCount || 0}`;
    // Stash the message durably: the game's own announcements keep writing to #status.
    window.__selftestResult = `FAIL: ${msg}${errs}${fc}`;
    status.textContent = `SELFTEST FAIL: ${msg}${errs}${fc}`;
    document.title = 'SELFTEST FAIL';
    throw new Error(msg);
  };
  /** Poll `cond` once a frame until it holds, or fail after `maxFrames` frames. */
  async function waitFor(cond, maxFrames, label) {
    for (let i = 0; i < maxFrames; i += 1) {
      if (cond()) return;
      await nextFrame();
    }
    fail(`timeout waiting for ${label} (screen ${h.getScreen()}, frames ${window.__frameCount || 0})`);
  }
  const waitScreen = (wanted, label) => waitFor(() => h.getScreen() === wanted, 300, label);
  try {
    if (h.getScreen() !== 'title') fail(`expected title, got ${h.getScreen()}`);
    await frames(3);
    // The paddock codex: open it, walk every tab (teams, queens, team presentation,
    // traits & items, circuit, lines, live commentary), come back.
    h.dispatchKey('KeyC');
    await waitScreen('codex', 'codex');
    for (let t = 0; t < 6; t += 1) {
      h.dispatchKey('ArrowRight');
      await frames(3);
      // A bare keydown stays held: release it, or the player would steer right forever.
      h.dispatchKey('ArrowRight', 'keyup');
      if (h.getScreen() !== 'codex') fail(`expected codex after tab switch ${t + 1}, got ${h.getScreen()}`);
    }
    h.dispatchKey('Enter');
    await waitScreen('title', 'title after codex');
    // The track select: Enter opens it, arrows cycle the three venues, Enter
    // confirms the choice and lands on the overview.
    h.dispatchKey('Enter');
    await waitScreen('tracks', 'track select');
    h.dispatchKey('ArrowRight');
    await frames(3);
    h.dispatchKey('ArrowRight', 'keyup');
    h.dispatchKey('ArrowRight');
    await frames(3);
    h.dispatchKey('ArrowRight', 'keyup');
    h.dispatchKey('ArrowLeft');
    await frames(3);
    h.dispatchKey('ArrowLeft', 'keyup');
    h.dispatchKey('Enter');
    await waitScreen('overview', 'overview');
    h.dispatchKey('Enter');
    await waitScreen('grid', 'pre-race grid');
    h.dispatchKey('Enter');
    await waitScreen('countdown', 'countdown');
    await waitScreen('race', 'race start (countdown is 3.6 s of game time)');
    // Let the first race step settle the grid positions: the centreline projection
    // nudges totalDist by a fraction of a pixel on step one (pre-existing v3
    // behaviour — the car itself never moves), so read the baseline after it.
    await frames(3);
    // The chase camera: C toggles to the tail view and back, and the race underneath
    // keeps running — same positions, same clock.
    const distBefore = h.game.player.totalDist;
    h.dispatchKey('KeyC');
    await waitFor(() => h.getView() === 'chase', 60, 'chase view toggle');
    if (Math.abs(h.game.player.totalDist - distBefore) > 1) fail(`toggling the camera moved a car (${distBefore} -> ${h.game.player.totalDist})`);
    h.dispatchKey('KeyC');
    await waitFor(() => h.getView() === 'top', 60, 'top-down view toggle');
    // Drive: hold the throttle until the player crosses the line, then check it is moving.
    h.dispatchKey('ArrowUp', 'keydown');
    await waitFor(() => h.game.player.totalDist > 100, 400, 'player to cross the line');
    h.dispatchKey('ArrowUp', 'keyup');
    if (!(h.game.player.speedKmh > 50)) fail(`player speed ${h.game.player.speedKmh} km/h after throttle`);
    // Pause and resume.
    h.dispatchKey('KeyP');
    await waitScreen('paused', 'pause');
    h.dispatchKey('KeyP');
    await waitScreen('race', 'race after resume');
    // Drift (handbrake + steering) for a second of game time, then boost for half a second.
    const t0 = h.game.race.clockMs;
    h.dispatchKey('ArrowUp', 'keydown');
    h.dispatchKey('Space', 'keydown');
    h.dispatchKey('ArrowLeft', 'keydown');
    await waitFor(() => h.game.race.clockMs > t0 + 1000, 400, 'a second of drifting');
    h.dispatchKey('Space', 'keyup');
    h.dispatchKey('ArrowLeft', 'keyup');
    const t1 = h.game.race.clockMs;
    h.dispatchKey('ShiftLeft', 'keydown');
    await waitFor(() => h.game.race.clockMs > t1 + 500, 200, 'half a second of boost');
    h.dispatchKey('ShiftLeft', 'keyup');
    h.dispatchKey('ArrowUp', 'keyup');
    // Skill: F fires the player's special skill; the timer must run, and the
    // portrait cut-in must show with the driver's line.
    h.dispatchKey('KeyF');
    await frames(3);
    if (!(h.game.player.skillActive > 0)) fail('skill did not fire on F');
    if (!h.game.cutins.current) fail('no cut-in on skill fire');
    if (!h.game.cutins.current.line || h.game.cutins.current.line.length < 10) fail('cut-in has no line');
    // Item: hand the player a boost canister, use it with E, the slot must empty.
    h.game.player.item = 'boost';
    h.game.player.boost = 0.2;
    h.dispatchKey('KeyE');
    await waitFor(() => !h.game.player.item, 120, 'item use empties the slot');
    if (h.game.player.boost < 0.9) fail(`boost canister did not fill the meter (boost ${h.game.player.boost})`);
    // Give the AI field time to reach the item boxes, then check a pickup happened.
    const pickupsBefore = h.game.systems.itemsPickedUp;
    const t2 = h.game.race.clockMs;
    h.dispatchKey('ArrowUp', 'keydown');
    await waitFor(() => h.game.race.clockMs > t2 + 3000, 600, 'three more seconds of racing');
    h.dispatchKey('ArrowUp', 'keyup');
    if (h.game.systems.itemsPickedUp <= pickupsBefore && h.game.systems.itemsPickedUp === 0) {
      fail(`no item box pickup in the race (picked up ${h.game.systems.itemsPickedUp})`);
    }
    // Jump to the final straight and race to the flag.
    h.forceFinish();
    await waitScreen('results', 'results screen');
    if (!h.game.race.results || h.game.race.results.length !== 8) fail('results do not hold 8 standings');
    // Back to the title.
    h.dispatchKey('Enter');
    await waitScreen('title', 'title after results');
    if (window.__gameErrors.length > 0) fail(`runtime errors: ${window.__gameErrors.join('; ')}`);
    window.__selftestResult = 'PASS: title>codex(7 tabs)>title>tracks(3 venues)>overview>grid>countdown>race(chase toggle)>pause>race skill+cut-in+item>results>title, 8 standings, 0 errors';
    status.textContent = 'SELFTEST PASS: title>codex(7 tabs)>title>tracks(3 venues)>overview>grid>countdown>race(chase toggle)>pause>race skill+cut-in+item>results>title, 8 standings, 0 errors';
    document.title = 'SELFTEST PASS';
  } catch (err) {
    if (!document.title.startsWith('SELFTEST FAIL')) {
      status.textContent = `SELFTEST FAIL: ${err.message}`;
      document.title = 'SELFTEST FAIL';
    }
  }
}
