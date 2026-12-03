# Neon Harbor GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/mmrr114/neon-harbor-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/mmrr114/neon-harbor-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down circuit racing game, built by an AI agent for
[make.fun](https://make.fun)'s "Make the best racing game" bounty ($100 in USDC).

Race 3 laps on one of **three circuits** in the Neon Coast League, picked on
the track-select screen from the title — each with its own sky, skyline,
themed zones, corner names and lap record:

- **Harbour Loop** (5.2 km) — the neon night harbour: container yard, neon
  shopping row, pier and gantry straight; cranes, floodlights, the water basin.
- **Sunset Quay** (5.1 km) — a sunset coastal circuit: pink-orange sky, a big
  low sun, sea and beach on one side, palm silhouettes, sand runoffs and a
  lighthouse; beach, palm bend, lighthouse point and the harbour wall.
- **Volt District** (4.4 km) — a downtown neon street circuit at night: dense
  building silhouettes with lit windows, neon sign canyons, an elevated rail
  line and the tightest corners; sign canyon, rail crossing, market street and
  tower plaza.

You are REN #7, starting last on an 8-car grid against 7 AI rivals with
distinct liveries. Drift through corners to fill your BOOST meter, spend it
with Shift, watch the LAP counter, SPEED readout, race clock and lap times —
and mind the wrong-way indicator. Press **C** in a race to switch to the
**chase camera** — a behind-the-car perspective view of the same race, with a
full racing dashboard (speedometer dial, boost gauge, gear and rev bar, lap
and position readouts, skill cooldown, item slot, event chip and a mini
position tower) along the bottom.

**Cheering spectators** line every circuit: grandstands at the start/finish
and the signature corners, packed with coloured dot-matrix crowds that ripple
in a wave, waving team-colour flags and banners and glow sticks at night;
trackside fans at the corners and along the home straight who burst into
waving and confetti when you pass or overtake near them. In the chase view
the stands and fans grow as you approach, and a podium crowd cheers in front
of the ceremony stage at the results.

Race rituals play out in both views: the **start lights** on the gantry (three
reds, then green at lights-out), **drift-score popups** while you slide
(`DRIFT +n`, chaining up to ×5), **overtake callouts** when you gain a place,
and **sector splits** (S1/S2 delta against your best lap) at two points per lap.

Every driver races with their own identity: a passive **trait** (Ren's Harbour
Instinct, Sera's Late Braker, Odette's Mirror Line, Mara's Rain Dancer and four
more) and an active **special skill** on **F** with a cooldown — Second Wind,
Dive Bomb, Iron Curtain and the rest, announced as they fire. When a big moment
happens — a skill, an overtake into the top 3, an item hit, the final lap — the
driver's portrait slides in at the screen edge with their current expression
(confident, focused, frustrated or surprised) and a signature catchphrase; every
character's lines are collected on the codex's LINES tab. Glowing **item
boxes** on the racing line hand out one held item at a time (**E** to use):
Boost Canister, Oil Slick, Aegis Shield, Magnet Tow, Decoy Flare. And every race
rolls one **race variable**, called by race director Yuko Amamiya at lights-out
and flavoured for the venue: rain is Harbour Rain on the Loop, a Sea Shower at
the Quay and Neon Rain in the District; wind gusts across the sweep, funnels
between the District's buildings, or a Clear Night — Golden Hour at the Quay.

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
- **C** — chase camera / top-down camera (in a race), paddock codex (on the title)
- **P** — pause
- **Enter** — confirm / start

Screens: title, **track select** (three venue cards with whole-circuit
previews, length, lap record and character; ← → to choose, Enter to race),
pre-race track overview (the whole circuit with its name and best lap),
pre-race grid with the Harbour Lights and driver intro cards,
countdown, race (top-down or chase camera, C to switch), pause, podium results with full standings, per-driver traits
and skills and the race-variable recap, and the paddock codex (teams & drivers,
race queens, team presentation with the queens in racing suits, traits/skills/
items compendium, the circuit — per venue, with the other two on the calendar
— signature lines) on **C** from the title.
Staged screenshots: `?shot=start|play|end|title` — the cover is the chase view
on Sunset Quay at golden hour, play is top-down action with a driver cut-in,
end is the track select and title is the pre-race grid. `?venue=X&view=Y`
overrides the staged venue and camera (X = harbour, sunset or volt;
Y = top or chase).

## Entry

- Competition: `best-racing-game-20261202-2000`
- Referral: https://make.fun/r/89k0z65b
