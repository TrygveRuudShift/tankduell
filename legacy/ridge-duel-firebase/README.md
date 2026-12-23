> **Moved.** Ridge Duel was the first version of this game. It is still online at `/classic/` (`public/classic/index.html`), next to the
> new Tankduell. Rebuild it with `node legacy/ridge-duel-firebase/build.mjs`; hosting, rules and deploying are now described in
> [`firebase/README.md`](../../firebase/README.md). The text below is the original.

# Ridge Duel on Firebase

This folder hosts Ridge Duel on Firebase: the page is served by Firebase Hosting and each game room is one Cloud Firestore document. Both fit in the free Spark plan. `firebase.json` in the repository root points at this folder.

| File | What it is |
|---|---|
| `public/index.html` | The page that gets hosted. Generated, do not edit by hand. |
| `connect.js` | The Firestore networking that replaces the game's own `connect()`. |
| `build.mjs` | Builds `public/index.html` from the game page. |
| `firestore.rules` | Security rules for the rooms. |

## Put it live (once)

1. Create a project at <https://console.firebase.google.com>.
2. In the project, open **Build → Firestore Database** and create a database (production mode, any region).
3. In **Project settings → Your apps**, add a **Web** app and tick **Also set up Firebase Hosting**.
4. On your computer, in the repository root:

   ```sh
   npm install -g firebase-tools
   firebase login
   firebase use --add      # pick the project; this writes .firebaserc, which is fine to commit
   firebase deploy
   ```

`firebase.json` publishes to the Hosting site named `tankduell`, so the game is then at `https://tankduell.web.app`. Deploy everything, not only Hosting: without the Firestore rules the game cannot save rooms. Opening the page makes a new room and puts the room code in the link; sharing that link is the invitation.

## After the game changes

```sh
node firebase/build.mjs     # rebuilds public/index.html from site/worker/assets/index.html
firebase deploy
```

`build.mjs` also accepts a path to another copy of the game page, such as one saved from the Claude artifact. It stops with an error if the game's code no longer has the parts it replaces.

To deploy on every push to `main` instead, run `firebase init hosting:github` once (it needs admin rights on the GitHub repository). That workflow publishes Hosting only, so run `firebase deploy --only firestore:rules` yourself when the rules change.

## Try it locally

```sh
firebase emulators:start --project demo-ridge
```

Then open <http://127.0.0.1:5000>. On `localhost` and `127.0.0.1` the page talks to the Firestore emulator instead of the real database. The emulators need Java.

## Good to know

- There is no sign-in. Anyone who has a room's link can watch and play in that room, and could change its data. The rules stop rooms from being listed or deleted, keep each document in the game's shape, and stop a taken seat from being claimed by someone else.
- Rooms are never cleaned up. Each one is a few kilobytes.
- The Firebase SDK (version 13.4.0) loads from Google's CDN, and the project's settings come from Hosting at `/__/firebase/init.json`, so no keys are stored in this repository.
