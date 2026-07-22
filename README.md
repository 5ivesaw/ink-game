# INKDOM

**A Territory Strategy Game Where Words Become Reality**

INKDOM is a real-time 3D browser strategy game for two to six participants. Players move living-ink characters across a raised manuscript board, claim and fortify territory, contest five Rune Wells, and turn valid words from their private letter hands into exact, executable Word Contracts.

The game is fully playable with its deterministic offline referee. External AI and Firebase private rooms are optional integrations.

## Run locally

Requirements: Node.js 18.18+ and npm 9+.

```bash
npm install
npm run dev
```

Open the URL printed by Vite. Production verification:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

`npm run check` runs type checking, linting, all tests, and the production build in sequence.

## Architecture

- `src/engine/` contains versioned serializable types and deterministic state transitions: map generation, movement, territory, letters, word validation, contracts, effects, combat, connectivity, World Phases, victory, bots, fate, and theme state.
- `src/three/` renders the authoritative state with React Three Fiber. The board uses bounded geometry, exact board-coordinate anchoring, orbit/pan/zoom controls, and state-driven parabolic character hops.
- `src/ai/` contains an in-memory credential closure and constrained OpenAI-compatible adapter. The provider may improve prose and whitelisted visual tokens; it cannot change locked mechanics.
- `src/net/` contains the Firebase Anonymous Auth / Realtime Database room adapter. Non-host clients submit constrained intents; only the host commits canonical state.
- `src/audio/` uses browser-native Web Audio synthesis, so there are no licensed sound files or autoplay downloads.
- `src/ui/` contains the title, setup, room, game HUD, contract, Codex, settings, handoff, combat, and results interfaces.

The React UI never owns authoritative game rules. `reduceGameIntent` checks actor identity, revision, duplicate intent IDs, phase, targets, and legality before returning a new state.

## Game modes

- **Solo:** one human plus one to five deterministic heuristic Archivists at Easy, Normal, or Hard intent frequency.
- **Pass & Play:** two to six humans with a private handoff screen between turns.
- **Private Room:** Firebase-backed anonymous rooms with presence, ready state, canonical host commits, constrained guest intents, reconnect identity, short room codes, and explicit deletion.
- **Tutorial:** a guided live match with a guaranteed castable opening hand.
- **Fallback Host:** default, private, deterministic, and offline.
- **External AI Host:** optional provider enrichment with automatic fallback.
- **Human Host:** exposes conservative contract-edit controls and visibly records the ruling source.

## Firebase private rooms

1. Create a Firebase project and a Web app.
2. Enable **Anonymous** sign-in under Authentication → Sign-in method.
3. Create a Realtime Database.
4. Copy `.env.example` to `.env.local` and enter the public Firebase Web-app fields:

   ```bash
   cp .env.example .env.local
   ```

5. Install the Firebase CLI and deploy the included rules:

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use YOUR_PROJECT_ID
   firebase deploy --only database
   ```

6. Run or build the app again.

Firebase Web-app configuration identifies a project and is intentionally public; authorization is enforced by `firebase.rules.json`. Never place an AI provider credential in Firebase configuration, room state, environment variables prefixed with `VITE_`, or database paths.

Without this owner-supplied project, the Private Room screen explains the missing configuration and all offline modes continue working.

## External AI provider

The game accepts an OpenAI-compatible Chat Completions base URL, model name, and Bearer or `x-api-key` authorization from Settings. The credential:

- exists only in a module closure in the host tab;
- is never placed in React state, game state, URLs, storage, logs, room data, exports, or service-worker caches;
- is sent only to the base URL entered by the host with `cache: "no-store"`;
- is cleared by **Forget key**, `pagehide`, `beforeunload`, room exit, and return to title.

The provider receives a locked, already-balanced contract and may return only bounded prose plus visual enum choices. Zod validates the result. Unsupported output, malformed JSON, timeout, rate limit, CORS failure, or missing credentials leaves the local fallback contract in place and never freezes a turn.

### ChatGPT subscriptions, Codex sign-in, and third-party OAuth proxies

ChatGPT and API billing are separate. A ChatGPT Plus subscription does not include general OpenAI API usage. Official Codex clients can sign in with ChatGPT for Codex use, but that does not make a third-party static web game an official unlimited API client. INKDOM therefore does not intercept Codex OAuth tokens or ship an unofficial ChatGPT-account proxy as its default host.

The custom base-URL field can technically target a user-controlled compatible relay, including a local one, but the owner is responsible for that relay's security, provider terms, availability, and CORS policy. INKDOM never starts, downloads, or silently selects a proxy. The safe zero-configuration default is the bundled fallback referee.

Official references:

- [ChatGPT Plus: API usage is separate](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus)
- [Managing ChatGPT and API billing separately](https://help.openai.com/en/articles/9039756-managing-billing-settings-on-chatgpt-web-and-platform)
- [Using Codex with a ChatGPT plan](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)

## Safe arbitrary-word system

The bundled English lexicon validates a normalized, single English word against the active private hand and public Word Graveyard. The local referee combines word semantics with a bounded reading of the pitch, then emits only supported primitives. Word length sets the maximum deterministic budget:

- Trick, 3–4 letters: one tile, one round.
- Spell, 5–7: up to three connected tiles, two rounds.
- Event, 8–10: up to six tiles with visible counterplay.
- Legend, 11+: up to ten tiles or a major temporary rule.

Every contract shows **Original Request**, **Approved Version**, **What Changed**, **Why**, exact targets, timing, and counterplay. Accepted letters are consumed only after a current-revision contract passes validation. AI text is never rendered as HTML and is never executed.

`VisualRecipe` supports only fixed themes, motifs, palettes, animations, particle presets, target coordinates, duration ranges, and accessibility descriptions. Invalid recipes receive a safe fallback. The renderer—not an AI response—creates all WebGL geometry and audio.

## GitHub Pages

The app uses relative Vite assets and hash-safe application routes, so it works at both `username.github.io` and `username.github.io/repository-name/`.

1. Push the repository to GitHub.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **GitHub Actions**.
4. Push to `main`, or run **Actions → Deploy INKDOM to GitHub Pages → Run workflow**.

The workflow in `.github/workflows/deploy-pages.yml` installs from `package-lock.json`, then type-checks, lints, tests, builds, uploads, and deploys `dist/`. For online rooms, add the five `VITE_FIREBASE_*` values as repository Actions variables and map them into the build step if you want the public deployment connected to Firebase. Do not add provider credentials.

## Replacing providers

- Implement the same bounded enrichment contract as `src/ai/provider.ts`; keep deterministic primitives locked and validate all returned fields.
- Implement the room methods exposed by `FirebaseRoomService` to replace realtime transport. Preserve anonymous identity mapping, monotonic revisions, host-only canonical commits, and constrained intent submission.

## Privacy and accessibility

INKDOM has no advertising, analytics, trackers, telemetry, fingerprinting, or third-party chat. Only harmless local presentation preferences use `localStorage`. Territory uses symbol, shape, and color. The interface includes visible focus states, keyboard word entry, touch targets, a searchable in-match Codex, screen-reader status announcements, high contrast, reduced motion, reduced intensity, and quality levels.

## Owner-supplied configuration

- A Firebase project is required only for real online rooms.
- A provider endpoint and temporary credential are required only for external AI prose enrichment.
- No configuration is required for solo, bots, tutorial, pass-and-play, the full rules engine, arbitrary-word fallback contracts, 3D effects, or procedural sound.

## Asset notices

See `ASSET_LICENSES.md`. The two chainsaw SVG exports and `untitled.png` in the repository root are source references supplied by the owner and are not loaded by the game.
