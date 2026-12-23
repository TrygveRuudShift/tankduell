# Tankduell

Turn-based artillery for two in the browser. TypeScript, three.js, Preact, Vite. Read `docs/DESIGN.md` before changing the simulation, the netcode or the look.

## Commands

- `npm run dev` (port 5173), `npm run build`, `npm start` (Wi-Fi server on port 3000), `npm run typecheck`
- `npm test`, or one file: `node --test --test-reporter=spec tests/pace.test.ts`. One campaign world: `WORLD=2 node --test tests/campaign.test.ts` (0 to 4)
- `npm run test:rules` needs Java 25. `npm run deploy` publishes to Firebase and needs the owner's login

## Rules that are easy to break

- `src/sim`, `src/core` and `src/data` must stay deterministic: no `Math.sin/cos/atan2/pow/exp/hypot/random`, no `**`, no `Date`. Use `src/core/dmath.ts` and the world's own random numbers. World state is plain JSON.
- Any change in `src/core`, `src/data`, `src/sim` or `src/game` changes the version two devices compare, so both need the new build.
- Node runs the source directly: only erasable TypeScript (no enums, no parameter properties), and imports end in `.ts` or `.tsx`.
- Every phase must end by itself. If something can roll, burn or fly for long, add a case to `tests/pace.test.ts`.
- three.js r188: `PCFSoftShadowMap` is gone, and tone mapping only happens when drawing to the canvas.
- New art, weapons or hats: run `node scripts/make-art.mjs` with the dev server running, or the menus show old pictures.

## Looking at things

The dev server has `/dev/models.html?set=critters|hats|paints|units|bosses|props|shells|decor`, `/dev/scene.html?map=apple&tier=0` and `/dev/battle.html`. In the game, `window.tankduell` is the app.

`site/`, `legacy/` and `public/classic/` are older versions. Leave them as they are.
