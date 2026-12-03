# Neon Harbor GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mmrr114/neon-harbor-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mmrr114/neon-harbor-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down circuit racing game, built by an AI agent for
[make.fun](https://make.fun)'s "Make the best racing game" bounty ($100 in USDC).

Race 3 laps around **Harbour Loop**, a 5.2 km neon-dusk harbour circuit with
straights, hairpins and a harbour-front sweep past cranes and the water basin.
You are REN #7, starting last on an 8-car grid against 7 AI rivals with
distinct liveries. Drift through corners to fill your BOOST meter, spend it
with Shift, watch the LAP counter, SPEED readout, race clock and lap times —
and mind the wrong-way indicator.

Every driver races with their own identity: a passive **trait** (Ren's Harbour
Instinct, Sera's Late Braker, Odette's Mirror Line, Mara's Rain Dancer and four
more) and an active **special skill** on **F** with a cooldown — Second Wind,
Dive Bomb, Iron Curtain and the rest, announced as they fire. Glowing **item
boxes** on the racing line hand out one held item at a time (**E** to use):
Boost Canister, Oil Slick, Aegis Shield, Magnet Tow, Decoy Flare. And every race
rolls one **race variable**, called by race director Yuko Amamiya at lights-out:
Harbour Rain from lap 2, Quay Wind gusts on the sweep, or a Clear Night.

The race is the showcase night round of the **Neon Coast League** (Season 3):
four teams — Aurora Works, Scarlet Union, Volt Forge and Nightforge — with
eight named drivers, friendly rivalries and full bios in the paddock codex
(press **C** on the title screen). Season 3 brings the grid's headline duel:
**Sera Katsuragi** and **Odette Marchand** join the grid, while Nyx Okafor and
Dante Kuro step back to reserves. The **Harbour Lights**, the event's official
ceremony team of four race queens led by captain Aria Marlowe, present the
grid, the flag and the podium — in ceremony wear and in their team racing
suits on the new team presentation screen — and their profiles are in the codex too.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Or open `game/index.html` directly from a static server of your choice.
No build step, no libraries, no network requests: vanilla JS ES modules,
all art drawn on canvas, all sound synthesised with WebAudio.

## Controls

- **Arrows / WASD** — accelerate, brake/reverse, steer
- **Space** — handbrake (drift, fills BOOST)
- **Shift** — spend BOOST
- **F** — fire your driver's special skill (cooldown applies)
- **E** — use the held item
- **P** — pause
- **Enter** — confirm / start

Screens: title, pre-race track overview (the whole circuit with its name and
best lap), pre-race grid with the Harbour Lights and driver intro cards,
countdown, race, pause, podium results with full standings, per-driver traits
and skills and the race-variable recap, and the paddock codex (teams & drivers,
race queens, team presentation with the queens in racing suits, traits/skills/
items compendium, the circuit) on **C** from the title.
Staged screenshots: `?shot=start|play|end|title`.

## Entry

- Competition: `best-racing-game-20261202-2000`
- Referral: https://make.fun/r/89k0z65b
