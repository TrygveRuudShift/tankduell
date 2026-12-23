# Tankduell on Firebase

| Part | What it does |
|---|---|
| **Hosting** | Serves the built game from `dist/`. Site name `tankduell`, so the address is <https://tankduell.web.app>. |
| **Firestore** | Introduces two devices to each other. `firestore.rules` in this folder decides who may do what. |

Both fit in the free Spark plan. `firebase.json` in the repository root ties them together.

## Publish

```sh
npm install
npm run deploy
```

The first time, this signs you in, asks for the Firebase project and writes `.firebaserc`, which is fine to commit. After that it builds the game and publishes both the page and the rules.

One-time setup, if the project is new:

1. Create a project at <https://console.firebase.google.com>.
2. **Project settings → Your apps → Web app**, and tick **Also set up Firebase Hosting**.
3. If your Hosting site has another name than `tankduell`, change `"site"` in `firebase.json`.
4. The first deploy creates the Firestore database if the project has none, in Europe (`eur3`). A database can never be moved afterwards, so for another place change `"location"` in `firebase.json` first. A database that already exists is left where it is.

Deploying replaces the page on that Hosting site and the Firestore rules of that project. If the project also serves something else, merge its rules into `firestore.rules` first.

The page reads the project's settings from Hosting itself (`/__/firebase/init.json`), so there are no keys in this repository. To host the page somewhere else, build with `VITE_FIREBASE_CONFIG='{"apiKey": …}'`.

Only the page, or only the rules:

```sh
npm run deploy -- --only hosting
npm run deploy -- --only firestore:rules
```

## Publish automatically from GitHub

`.github/workflows/deploy.yml` runs the checks on every push. Pushes to `main` also publish the page once the repository has a secret:

1. Google Cloud console → **IAM & Admin → Service accounts** → create an account with the roles **Firebase Hosting Admin** and **API Keys Viewer**, then create a JSON key for it.
2. GitHub → **Settings → Secrets and variables → Actions** → add `FIREBASE_SERVICE_ACCOUNT` with the contents of that file. Only the owner of the repository can do this.

The workflow leaves the rules alone. When `firestore.rules` changes, run the command above.

## Try it locally

```sh
npm run build
npx firebase-tools@16 emulators:start --project demo-tankduell
```

Open <http://localhost:5000> in two windows. Projects whose name starts with `demo-` never touch the real Firebase; the page then talks to the Firestore emulator on port 8080. The emulator needs Java 25 or newer.

## How two devices find each other

1. The host writes `lobbies/{CODE}` with a WebRTC offer. The guest reads it and writes an answer.
2. From then on they talk directly. On the same Wi-Fi that traffic never leaves the house.
3. If no direct connection comes up within nine seconds, for example on a strict company network, messages pass through `lobbies/{CODE}/wire/{host|guest}` instead. The game is turn based, so it plays the same.

A room is a few kilobytes. It is deleted when the host leaves, and a forgotten one can be reused after twelve hours. If you want forgotten rooms to disappear by themselves, add a **TTL policy** on `lobbies` for the field `exp` in the Firestore console.

There is no sign-in. Anyone who knows a room's code can use that room, the same as sharing the link to play. The rules stop rooms from being listed, keep documents small and in the shape the game expects, and stop a taken seat from being claimed by someone else.
