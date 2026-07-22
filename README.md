<p align="center">
  <img src="./docs/readme/inkdom-hero.svg" width="100%" alt="INKDOM — Write the word. Rewrite the world." />
</p>

<h1 align="center">INKDOM</h1>

<p align="center">
  <strong>A Territory Strategy Game Where Words Become Reality</strong><br />
  A turn-based 3D browser game for 2–6 players, powered by deterministic rules and safe Word Contracts.
</p>

<p align="center">
  <a href="https://5ivesaw.github.io/ink-game/"><img alt="Play INKDOM" src="https://img.shields.io/badge/PLAY_IN_BROWSER-0b1317?style=for-the-badge&logoColor=white&labelColor=14b8a6&color=10151d" /></a>
  <a href="https://github.com/5ivesaw/ink-game/actions/workflows/deploy-pages.yml"><img alt="Deploy status" src="https://img.shields.io/github/actions/workflow/status/5ivesaw/ink-game/deploy-pages.yml?style=for-the-badge&label=BUILD&labelColor=18140d&color=d9bd69" /></a>
  <img alt="38 tests" src="https://img.shields.io/badge/TESTS-38_PASSING-62d7be?style=for-the-badge&labelColor=0c1117" />
  <img alt="No API required" src="https://img.shields.io/badge/API-NOT_REQUIRED-e9d487?style=for-the-badge&labelColor=0c1117" />
</p>

<p align="center">
  <a href="https://5ivesaw.github.io/ink-game/">Play now</a>
  · <a href="#the-game">The game</a>
  · <a href="#words-become-rules">Word Contracts</a>
  · <a href="#architecture">Architecture</a>
  · <a href="#run-it-locally">Run locally</a>
  · <a href="#deploy-your-own-copy">Deploy</a>
</p>

---

INKDOM is a tactical land-grab played across a raised, living manuscript. Move one square at a time. Claim routes, reinforce chokepoints, sever supply lines, fight for five Rune Wells—and build abilities from the letters in your hand.

The twist is the referee: spell a recognized English word, choose a target, and describe the fantasy. INKDOM compiles that request into a bounded, executable contract. If the request is too strong, every reduction is shown before you spend a single letter.

> [!TIP]
> **The public build is live now.** Solo, tutorial, bots, pass-and-play, the offline referee, 3D effects, and procedural audio need no account or API key. [Enter the archive →](https://5ivesaw.github.io/ink-game/)

<p align="center">
  <a href="https://5ivesaw.github.io/ink-game/">
    <img src="./public/art/inkdom-key-art.webp" width="100%" alt="A cinematic view of INKDOM's manuscript board, rune towers, living ink players, walls, and spell effects" />
  </a>
</p>

<p align="center"><sub>Original INKDOM key art. The playable board is rendered in real time with Three.js.</sub></p>

<p align="center">
  <img src="./docs/readme/feature-grid.svg" width="100%" alt="Six core INKDOM systems: deterministic authority, Word Contracts, 3D tactics, offline referee, private rooms, and accessible presentation" />
</p>

## The game

Every turn is a compact strategic decision:

1. **Move or Focus.** Step exactly one orthogonal tile, or exchange up to three letters.
2. **Shape territory.** Neutral tiles become yours; revisiting your own unfortified tile raises a shield.
3. **Resolve a clash.** Enter hostile ground to roll seeded d6 combat, with adjacency and optional letter sacrifice.
4. **Cast a word.** Assemble letters, select exact board targets, and describe what the word should do.
5. **Read the contract.** Compare the original fantasy with the fair, engine-legal version before accepting.
6. **Survive the World Phase.** Delayed hazards and active effects resolve; disconnected land begins to fade.

Control three of the five Rune Wells until the beginning of your next turn to win. If nobody does, Round 18 ends in **Dominion**: connected territory plus objective control, followed by deterministic tiebreakers.

### Strategic systems

| Territory | Words | Objectives |
| --- | --- | --- |
| Claim, fortify, crack shields, capture, disconnect, fade, and reconnect territory. | Draw from weighted letters, protect vowel access, Focus bad hands, and retire used words to the public Graveyard. | Contest five fairly placed Rune Wells, react to visible victory threats, or win the Round-18 Dominion count. |
| Orthogonal movement keeps routes readable. Homes remain protected. | One accepted word per turn; letters are spent only when a current-revision contract is accepted. | Seeded boards scale from 9×9 to 17×17 and retry automatically when fairness validation fails. |

### Play your way

| Mode | Participants | External service | Current behavior |
| --- | ---: | --- | --- |
| **Solo campaign** | 2–6 total | None | One human against deterministic Easy, Normal, or Hard Archivists. |
| **Interactive tutorial** | Guided match | None | Four contextual stages teach movement, words, contracts, and Rune victory. |
| **Pass & Play** | 2–6 humans | None | Private handoff curtain prevents the next player from seeing the previous hand. |
| **Private Room** | 2–4 seats | Firebase | Anonymous room codes, presence, ready states, constrained guest intents, and host-owned canonical state. |
| **Offline Referee** | Any local mode | None | Bundled dictionary, semantic interpretation, conservative balancing, and safe visual recipes. |
| **External AI** | Host option | Compatible endpoint | Optional prose and whitelisted visual enrichment; it cannot alter locked mechanics. |
| **Human Host** | Host option | None | Trust mode with visible rulings and conservative area/duration adjustments. |

## Words become rules

<p align="center">
  <img src="./docs/readme/word-contract.svg" width="100%" alt="A valid word and player fantasy being transformed into a precise, balanced, executable INKDOM Word Contract" />
</p>

The word system is not a cosmetic chat response and it is not a tiny preset spell list. A proposal passes through six deterministic gates:

```text
letters → dictionary → semantic family → tier budget → legal primitives → exact game state
```

- The bundled English lexicon validates one normalized word against the private hand and public Word Graveyard.
- The word and pitch are interpreted as untrusted game data, never as instructions.
- Word length defines the maximum area, duration, and power budget.
- The referee selects from 13 serializable effect primitives such as claim, fortify, crack, protect, block, push, teleport, hazard, draw, and mark.
- The player sees **Original Request**, **Approved Version**, **What Changed**, **Why**, timing, targets, warnings, and counterplay.
- Only acceptance spends letters. Withdrawals, revisions, provider failures, and stale contracts cost nothing.

| Tier | Word length | Normal contract envelope |
| --- | ---: | --- |
| **Trick** | 3–4 | 1 tile · up to 1 round · small tactical influence |
| **Spell** | 5–7 | Up to 3 connected tiles · up to 2 rounds |
| **Event** | 8–10 | Up to 6 tiles · major but answerable influence |
| **Legend** | 11+ | Up to 10 tiles · one dramatic temporary rule with counterplay |

Requests for instant victory, permanent invulnerability, deleted Homes, unlimited resources, hidden punishments, unsupported mechanics, or unrelated effects are never executed. The referee converts them into the closest conservative interpretation and makes the compromise obvious.

## Architecture

<p align="center">
  <img src="./docs/readme/architecture-map.svg" width="100%" alt="INKDOM authority architecture: player surface, intent validation, deterministic engine, and canonical state, with optional AI and Firebase adapters outside the authority boundary" />
</p>

The UI does not own the rules. Every human, bot, and remote action becomes a versioned `GameIntent`; `reduceGameIntent` checks the actor, revision, intent ID, phase, target, and legality before producing the next immutable game state.

| Layer | Responsibility |
| --- | --- |
| [`src/engine/`](./src/engine/) | Seeded map generation, rules, letters, words, contracts, effects, combat, connectivity, fate, victory, bots, migration, and theme derivation. |
| [`src/three/`](./src/three/) | Instanced 3D board, exact tile anchoring, orbit/pan/zoom, state-driven character hops, and bounded visual effects. |
| [`src/ai/`](./src/ai/) | In-memory credential holder and constrained OpenAI-compatible creative-enrichment adapter. |
| [`src/net/`](./src/net/) | Firebase Anonymous Auth, Realtime Database rooms, presence, constrained intents, and host-only canonical commits. |
| [`src/audio/`](./src/audio/) | Browser-native Web Audio ambience and event synthesis; no downloaded sound pack. |
| [`src/ui/`](./src/ui/) | Title, setup, lobby, game HUD, contracts, Codex, settings, handoff, combat, and results. |

### Designed to stay responsive

- Instanced board geometry and demand-driven React Three Fiber rendering.
- Bounded device-pixel ratio, particles, ambient glyphs, shadows, and effect duration.
- High, Balanced, Performance, and Automatic quality levels.
- Input remains available while a provider request is pending.
- State-driven 580 ms parabolic hops; animation never decides game results.
- Reduced-motion, reduced-intensity, high-contrast, keyboard, touch, and pattern-based territory paths.

### AI safety and credential boundaries

- No `eval`, `new Function`, untrusted HTML, raw AI SVG, runtime code generation, or dynamic script insertion.
- Provider output is short JSON validated by Zod against fixed prose and visual enums.
- The deterministic contract exists before optional AI enrichment; targets, values, primitives, and timing stay locked.
- After the host saves a provider key, it lives only in a module-local memory closure. It is never written to game state, URLs, Firebase, `localStorage`, `sessionStorage`, IndexedDB, or logs.
- The key is cleared on **Forget key**, page hide, unload, room exit, and return to title.
- Firebase rules restrict canonical writes to the recorded host and bound player-controlled strings and intent payloads.
- No advertising, analytics, telemetry, fingerprinting, or trackers.

## Run it locally

**Recommended:** Node.js 20 and npm 10. Node 20 is the exact version used by CI.

```bash
git clone https://github.com/5ivesaw/ink-game.git
cd ink-game
npm ci
npm run dev
```

Open the local URL printed by Vite. No configuration is required for solo, tutorial, bots, pass-and-play, the offline referee, procedural sound, or the 3D game.

### Quality gate

```bash
npm run check
```

That command runs strict TypeScript, ESLint with zero warnings, all Vitest tests, and the production build in sequence.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite development mode. |
| `npm run typecheck` | Run strict TypeScript project checks. |
| `npm run lint` | Lint the complete repository with zero warnings allowed. |
| `npm run test` | Run the 38 deterministic engine tests once. |
| `npm run test:watch` | Keep Vitest running during engine work. |
| `npm run build` | Type-check and emit the production site to `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run check` | Run the full release gate. |

<details>
<summary><strong>What the test suite covers</strong></summary>

Map fairness and trapped starts; movement, walls, gaps, claiming, rewards, fortification, shield breaking, and capture; connectivity, fading, and reconnection; vowel protection, hand limits, Focus, wildcards, and repeated words; contract tiers, power budgets, primitive and visual validation; combat bonuses, defender ties, and sacrifices; Rune threats, delayed victory, Round-18 Dominion, and tiebreakers; Fortune and Calamity eligibility; effect expiration; provider fallback; duplicate and stale intents; host authority, credential exclusion, theme transitions, and reduced-motion recipes.

</details>

## Optional integrations

### Firebase private rooms

1. Create a Firebase project and Web app.
2. Enable **Authentication → Sign-in method → Anonymous**.
3. Create a Realtime Database.
4. Copy the public Web-app identifiers into `.env.local`:

   ```bash
   cp .env.example .env.local
   ```

   ```dotenv
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_DATABASE_URL=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_APP_ID=
   ```

5. Deploy the included database rules:

   ```bash
   npm install --global firebase-tools
   firebase login
   firebase use YOUR_PROJECT_ID
   firebase deploy --only database
   ```

Firebase Web-app identifiers are public project configuration; authorization is enforced by [`firebase.rules.json`](./firebase.rules.json). Never put an AI-provider credential in Firebase config, room state, or a `VITE_*` variable.

For this GitHub Pages deployment, add the same five names under **Settings → Secrets and variables → Actions → Variables**, then rerun the Pages workflow. The current public deployment intentionally falls back to offline modes until the repository owner supplies them.

### External creative host

Open **Settings** inside INKDOM and provide an OpenAI-compatible Chat Completions base URL, model name, temporary credential, and Bearer or `x-api-key` authorization. Connection tests, 12-second cancellation, schema validation, and automatic local fallback are built in.

The selected endpoint must permit requests from the browser origin. INKDOM does not silently install a proxy or bypass provider policy. A ChatGPT subscription and API billing are separate; the game does not intercept Codex OAuth tokens or ship an unofficial account proxy. A user-controlled compatible relay can be entered as a custom base URL, but its security, terms, uptime, and CORS behavior belong to its operator.

Official background: [ChatGPT Plus and API usage](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus) · [ChatGPT and API billing](https://help.openai.com/en/articles/9039756-managing-billing-settings-on-chatgpt-web-and-platform) · [Codex with a ChatGPT plan](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)

## Deploy your own copy

INKDOM uses relative Vite assets and hash routing, so it works at both `username.github.io` and `username.github.io/repository-name/`.

1. Push the repository to GitHub.
2. Open **Settings → Pages** and select **GitHub Actions** as the source.
3. Push to `main`, or manually run **Actions → Deploy INKDOM to GitHub Pages → Run workflow**.

[`deploy-pages.yml`](./.github/workflows/deploy-pages.yml) performs the complete release gate:

```text
npm ci → typecheck → lint → 38 tests → production build → upload → deploy
```

The current deployment is [https://5ivesaw.github.io/ink-game/](https://5ivesaw.github.io/ink-game/).

## Repository map

```text
ink-game/
├── .github/workflows/       GitHub Pages release pipeline
├── art-source/              Lossless original key art
├── docs/readme/             GitHub-safe project artwork and diagrams
├── public/                  Production favicon and optimized key art
├── src/
│   ├── ai/                  Safe provider adapter and ephemeral credentials
│   ├── audio/               Procedural Web Audio
│   ├── engine/              Deterministic rules and tests
│   ├── net/                 Firebase room transport
│   ├── three/               3D board and effects
│   └── ui/                  Screens, HUD, dialogs, and overlays
├── firebase.rules.json      Realtime Database authorization rules
└── vite.config.ts           Subpath-safe production build
```

## Current boundaries

INKDOM is playable end to end, but these edges are intentionally stated rather than hidden:

- The hosted demo has no owner Firebase variables yet, so Private Room directs players to offline modes.
- Online rooms currently expose 2–4 human seats; spectators, automatic host transfer, and lobby bots are not implemented.
- The external provider enriches approved prose and visual tokens. It does not generate or execute mechanics.
- Human Host currently narrows target area or duration; it is not a complete primitive editor.
- Bots are legal and deterministic, with objective-focused heuristics; difficulty mainly changes word-casting frequency.
- Route, spawn, and reveal primitives currently resolve as conservative timed markers rather than full tunnel, creature-AI, or hidden-information subsystems.
- Automated coverage is engine-level unit/integration testing. Two-browser room E2E tests are not included.
- The full English dictionary is lazy-loaded but remains the largest production chunk.

## Assets and provenance

The key art was created specifically for INKDOM. Board geometry, pieces, Rune Wells, ownership treatments, visual effects, and sound are generated by original runtime code. See [`ASSET_LICENSES.md`](./ASSET_LICENSES.md) for the complete notice.

<p align="center">
  <strong>Write the word. Rewrite the world.</strong><br />
  <sub>React 18 · TypeScript 5.7 · Three.js · React Three Fiber · Vite 6 · Firebase · Zod · Web Audio</sub>
</p>
