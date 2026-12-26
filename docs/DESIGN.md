# How Tankduell works

*Critters. Cannons. Craters.*

## What it should feel like

- **Two people on a sofa, or two people far apart.** Everything is tuned for exactly two players. More tanks on the field are bots or second tanks, never a reason to wait.
- **Short waits.** From a shot to the next turn takes about five and a half seconds. Rolling things tire, robots fly out of holes instead of getting stuck, and a mission waits for people only, never for a bot partner.
- **Laughing beats winning.** A weapon earns its place by being funny to be hit by. Losing gives money, coins and the next pick.
- **Readable at arm's length on a phone.** Big shapes, thick outlines, few words.
- **Fair where it counts.** Upgrades only matter in the campaign and Last Stand. Versus is always even.

**Look:** a toy diorama. Glossy plastic tanks, clay hills cut like cake, a painted-tin interface with enamel buttons and cream paper. Lilita One for titles, Nunito for text, both served with the game.

## What there is to play

| | |
|---|---|
| **Classic Duel** | Take turns, best of three, with crates and wind |
| **Showdown** | Both plan a drive, a jump and a shot in secret, then everything happens at once |
| **Boom Ball** | Football. The ball only moves when something explodes near it |
| **King of the Hill** | Points for whoever holds the ring at the end of a turn |
| **Acorn Rush** | Race for golden acorns. A knockout steals one |
| **Brawl** | Damage is points, a knockout is worth 40, everyone comes back |
| **Arms Race** | The same ladder of weapons for both. One good hit gets you the next |
| **Critter Golf** | You are the ball. Fewest strokes wins |
| **Campaign** | Five worlds, 25 missions, three stars each, five bosses. Two tanks: two people, a person and a bot, or one person with both |
| **Last Stand** | Endless waves with an upgrade card in between. A daily run is the same for everyone |
| **Boss Rush** | All five bosses in a row |
| **Boot Camp** | Commander Quill teaches driving, aiming, wind and specials in about five minutes |

Versus rules that can be changed: match length, how weapons are handed out (Toybox, Draft, Shop, Everything, Basics), tanks each, health, turn timer, wind, crates, barrels and mines, rising water, the aim guide, and 2 against 2 with bots. On top come 18 twists such as low gravity, minefields or a pitch-dark map.

Ten critters each have a passive ability and a special that charges by dealing and taking damage. Coins buy hats, paint and trails. Trophies and the score against each friend are kept on the device.

## The code

```
src/core     deterministic maths, seeded random numbers, packing
src/data     everything you would tweak: weapons, critters, units, missions, maps, modes, perks
src/sim      the match itself. Pure rules, no screen, no clock
src/game     a match from first round to result: input, rounds, two devices, progress, Boot Camp
src/net      finding the other player and passing messages
src/render   three.js view of a World
src/audio    all sound, made on the device
src/input    keyboard, mouse, touch and gamepads
src/ui       menus and the in-match interface (Preact)
server       the Wi-Fi server behind `npm start`
dev          pages for looking at models, scenes and battles while working
```

### The simulation

`World` is plain JSON plus one `Terrain`. It moves in fixed steps, 60 a second. **The same setup and the same commands on the same ticks give the same match on every device.** Multiplayer, bots, the aim guide and the tests all lean on that, so code in `src/sim`:

- never uses `Math.sin`, `cos`, `atan2`, `pow`, `exp`, `hypot`, `random`, `**`, `Date` or `performance`. Browsers round these differently. `src/core/dmath.ts` has replacements, and a test fails when one slips in.
- never knows about the view. It puts what happened in `events`; the view and the sound pick them up.

**Terrain** is a signed distance field on a half-unit grid, with a material per point. Explosions subtract a circle, so edges stay round, normals come for free and a crater costs one small texture upload.

**A turn** goes intro → ready → aim → act (time to retreat) → settle → close. When everybody has to choose something, such as a Showdown plan, a draft pick or an upgrade card, the world stops in `barrier` until `resolve()` gets the answers.

**Bots and robots** run inside the simulation on every device. They spread their thinking over ticks by a fixed count, never by time.

### Two devices

Lockstep with turn ownership. Whoever's turn it is plays without any delay and streams commands stamped with a tick, plus "you may run up to here". The other device follows and never runs ahead of that. Nobody controls the flying and settling phases, so both simply run them.

After every turn both compare a hash of the world. If they ever differ, the guest takes over the host's copy and nobody notices.

The connection has three forms that look the same to the game: the Wi-Fi server, a direct WebRTC line, or messages through Firestore when no direct line is possible. It survives reloads, sleeping phones and switching to another browser. A bot can cover for a friend who dropped out. Rooms with four letters are on the Wi-Fi, five letters online. Different versions of the rules refuse to play together and say so.

The game can also run as a Claude page (an artifact), which may not open connections. There `src/net/page.ts` keeps each side's unconfirmed messages in the small live state that everyone with the page open shares. Build it with `VITE_PAGE=<address of the page> npx vite build --base ./`; the page must declare the `room` and `camera` capabilities. Its join links end in `#join-CODE`.

### The view

- **Ground:** one plane whose outline comes from the distance field in a texture, plus rims built from its contour.
- **Models** are written in code out of simple shapes (`kit.ts`) and baked into one mesh each with a shared material that knows paint, frost, soot and hit flashes.
- **Camera:** `director.ts` decides what matters (whose turn, the shell, the crater, the winner), `camera.ts` gets there softly.
- **Quality:** low has no post-processing and simple shadows; medium and high add bloom, blur in the distance and larger shadow maps. Model detail follows. The game picks a tier and lowers it by itself when frames take too long.
- **Pictures in the menus** are rendered from the same models: `npm run dev`, then `node scripts/make-art.mjs`.

### Sound

There are no sound files. `synth.ts` renders about 140 effects and ten songs from short recipes in a worker at startup. Music has layers that come and go with the action, and critters babble in their own voice.

### Interface

Written for touch first. Text and buttons scale with the screen through one root font size in `ui.css`, with separate layouts for upright phones, sideways phones and computers. Hints, labels and Boot Camp follow whatever was used last: touch, keyboard and mouse, or gamepad.

## Tests

`npm test` runs without a browser: identical results from identical input, every weapon fired and checked, every mode and mission played to the end by bots, two sessions kept in step over bad connections, how long things take to come to rest, all sounds, and the Wi-Fi server. `npm run test:rules` checks the Firestore rules.
