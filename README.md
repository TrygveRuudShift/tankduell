# Tankduell

![Tankduell](public/art/share.jpg)

Turn-based artillery for two. Critters in toy tanks, 76 silly weapons, and ground that stays blown up. It runs in the browser, on phones and computers.

- **Eight versus modes**, from Classic Duel and Showdown (both plan in secret, then fire together) to football with explosives and golf where you are the ball.
- **A co-op campaign** of 25 missions in five worlds with five bosses, **Last Stand** against endless robots, and **Boss Rush**.
- **Ten critters** with their own passive ability and special, 18 maps, 18 match twists such as low gravity, rising water and barrels everywhere, and a garage full of hats, paint and trails.
- **Play it your way:** one shared screen, two devices online, two devices on the same Wi-Fi without internet, or against a bot. Touch, mouse, keyboard and gamepads all work.
- Works offline once it has been opened, and can be installed to the home screen.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm start
```

This builds the game and prints an address and a QR code. Open it on both devices, choose **Two devices → On this Wi-Fi** on one and join from the other. Nothing leaves your network. If port 3000 is taken, use `PORT=9000 npm start`.

## Put it online

The game is made for Firebase: Hosting serves the page and Firestore helps two devices find each other. Both fit in the free plan.

```sh
npm run deploy
```

The first time, this opens a browser to sign in and asks which Firebase project to use. Details, one-time setup and automatic deploys from GitHub are in [`firebase/README.md`](firebase/README.md).

## Work on it

| Command | What it does |
|---|---|
| `npm run dev` | The game with live reload on <http://localhost:5173>, including Wi-Fi rooms |
| `npm test` | Simulation, modes, every weapon, all missions, two-player sync, audio and the Wi-Fi server |
| `npm run test:rules` | The Firestore rules, on the local emulator (needs Java 25 or newer) |
| `npm run typecheck` | TypeScript |
| `npm run build` | The finished site in `dist/` |

How it is put together is described in [`docs/DESIGN.md`](docs/DESIGN.md).

## Older versions

- `public/classic/` is Ridge Duel, the first online version. It is still served at `/classic/`; its sources are in `site/` and `legacy/ridge-duel-firebase/`.
- `legacy/node-prototype/` is the very first prototype.
