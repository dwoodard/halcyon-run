# Halcyon: Night Run

An endless night ride through city traffic, with ramps, tricks and Tony Hawk style chains. It runs in the browser with three.js, and the models are made with [Sculta](https://github.com/wrong-nebula/sculta).

<img src="icon/icon-512.png" width="256" alt="The Halcyon leaping over the city in front of a neon moon">

## Play

Serve this folder over http, then open <http://localhost:8000>. three.js loads from a CDN, so you need to be online.

```bash
python3 -m http.server 8000
```

| Key | Action |
|---|---|
| ↑ / ↓ | Throttle, brake |
| ← / → | Lean |
| Shift | Boost, and faster barrel rolls |
| Space | Hold and let go to jump |
| W | Go invincible, once a level is stored |
| In the air | ← → spin, ↑ ↓ flip, A D barrel roll, Space to dodge, hold it to brake |
| Quick ↓ ↑ | Wheelie, balance with ↑ ↓ and lean on ↓ to set it down |
| Quick ↑ ↓ | Stoppie, which slowly slows you down, balance with ↑ ↓ and lean on ↑ to set it down |
| Rail grind | Jump near the guard rail, balance with ← →, Space to jump off |
| C, M, P | Camera, mute, pause |

Lose the balance in a wheelie or stoppie and the wheel just drops back down. You only crash by leaning further over at the very edge.

Each trick adds points and a step of multiplier. Stop linking and the chain banks. Crash and you lose it.

Arrows on the road lead to a gap between two cars. They light up as you line up, and the whole lane glows when you are on a line that clears both cars. Riding the glowing lane slowly fills your boost, even while you are boosting. Green means it will still be open when you get there. Gold means you only make it if you boost now. Steer onto the arrows and let go, and the bike settles on them. The pull is stronger while you boost. On a clean line, time slows and the camera moves in right behind the helmet while you slip through. Riding through pays 400 to 600 points and three steps of multiplier, with more for a tighter gap.

If a jump is about to drop you into a car, press Space in the air. The bike darts to the nearest clear spot. Hold it to brake hard as well, and you keep braking after you land until you let go.

If you are about to hit a car, its lane turns orange, then red, and a white arrow swerves toward the way out. Follow it until the red is gone. Green arrows only ever mean a gap.

Gaps and tricks also fill the invincibility bar. Each full bar is stored as a level, up to three. Level 1 comes often, level 2 takes a good long run, and level 3 is rare. Holding a wheelie or a grind only counts a little. Tap W to spend everything you have stored: level 1 lasts 4 seconds, level 2 lasts 6 and level 3 lasts 8, and each is faster than the one before. You do not have to hold anything. Crash first and you lose what you stored.

During the burst nothing can crash you, and any car you hit is smashed out of the way. At levels 1 and 2 you steer. At level 3 the bike weaves through traffic by itself and takes every gap it can, and the arrows only nudge it to one side.

On a phone or tablet, hold it sideways. The left thumb leans, brakes, spins and balances, the right thumb has jump (which dodges in the air), boost and the trick buttons, and the throttle is automatic. Add `?touch` to the address to try the touch layout on a computer.

## Tuning the gap camera

Add `?tune` to the address and press Ride. The bike rides itself through a gap every few seconds while sliders change the camera angle and speed. "Copy numbers" copies your settings, and `CLOSE` in `index.html` holds the ones the game uses.

## Tests

```bash
node --test
```

The browser tests need Chrome. `test/desktop.test.mjs` compares the desktop keys and layout with a recorded baseline, so mobile work cannot change them.

## Files

- `touch.js`: the mobile controls. Desktop never loads it.
- `halo.js`: the desktop HUD under the bike and the marks on the cars. Phones never load it.

- `tune.js`: the gap camera sliders, loaded only with `?tune`.
- `sim.js`: the rules and all tuning numbers, with no rendering. Tests are in `sim.test.mjs`.
- `world.js`, `bike.js`, `audio.js`, `index.html`: rendering, bike and rider, sound, and the game loop.
- `kit.sp`: the city, traffic and ramp models. `./build.sh` rebuilds `kit.glb` and needs the `sculta` command.
- `icon/`: the app icon, rendered from the 3D bike. `node icon/build.mjs` rebuilds it.
- `models/halcyon/`: the bike, the rider and the rider rig.
