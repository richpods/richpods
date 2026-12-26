# RichPods

**RichPods** transforms traditional podcasts into multimedia experiences. Creators use the editor to enrich podcast episodes with interactive elements — maps, info boxes, charts, images, and slideshows — that are delivered to listeners at precisely the right moment during playback via an embeddable player.

## Components

* **Editor** (`editor/`) — A Vue.js single-page application where creators author RichPods by attaching interactive elements like maps, charts, info boxes, and slideshows to podcast episode chapters.
* **Player** (`player/`) — An embeddable Vue.js-based player that delivers the enriched multimedia content to listeners in sync with podcast audio playback.
* **Server** (`server/`) — A GraphQL API that powers the editor, player, and website, backed by Google Firestore and Cloud Storage.
* **Website** (`website/`) — A public-facing Nuxt site that introduces the RichPods project and serves as its landing page.
* **Shared** (`shared/`) — Vue components and assets for the frontends, plus TypeScript utilities for language handling, roles, and media checks used across the workspace.

This is a monorepo managed with [pnpm workspaces](https://pnpm.io/workspaces).

## Prerequisites

* **Node.js ≥ 26.0.0** (see `.nvmrc` — run `nvm use` if you use nvm)
* **[pnpm](https://pnpm.io/installation) ≥ 12.21.0** — the root `package.json` pins the project version

## Install dependencies

If you need pnpm, install the pinned version from the repository root.

```bash
npm install --global "$(node -p "require('./package.json').packageManager")"
```

Then install dependencies for all workspaces.

```bash
pnpm install
```

Commit any dependency changes together with the updated `pnpm-lock.yaml`. If your checkout lacks font files, follow the [font setup instructions](#fonts) before starting a frontend.

## Workspaces overview

| Workspace | Package name | Description |
|-----------|-------------|-------------|
| `editor/` | `@richpods/editor` | Vue.js SPA for authoring RichPods |
| `player/` | `@richpods/player` | Embeddable Vue.js-based RichPods player |
| `server/` | `@richpods/server` | GraphQL API server |
| `shared/` | `@richpods/shared` | Shared Vue components, composables, and assets |
| `website/` | `@richpods/website` | Public-facing Nuxt website |
| `cloud-functions/validate-mp3` | `@richpods/validate-mp3` | Cloud Function: MP3 validation on upload |
| `cloud-functions/check-verifications` | `@richpods/check-verifications` | HTTP function for scheduled feed verification checks |
| `cloud-functions/check-media` | `@richpods/check-media` | Cloud Function: episode media availability check |
| `cloud-functions/generative-ai-tools` | `@richpods/generative-ai-tools` | Cloud Function: AI transcript & chapter generation |

## Running workspaces

Run these commands from the repository root in separate terminals. Start the server first, then the frontends you need.

### 1. Server (GraphQL API)

Follow the [server setup instructions](server/README.md#local-development) to configure `server/.env.development`, credentials, and browser origins. The server loads `server/.env` by default, so specify the development file explicitly.

```bash
DOTENV_CONFIG_PATH=.env.development pnpm dev:server
```

### 2. Editor (Vite dev server)

Configure [Firebase Auth and the API endpoint](editor/README.md#local-development) in `editor/.env.development`.

```bash
pnpm dev:editor
# or: pnpm --filter @richpods/editor dev
```

### 3. Player (Vite dev server)

Set the [GraphQL endpoint](player/README.md#configuration) in `player/.env.development`. The player runs at `http://localhost:5174/player/`.

```bash
pnpm dev:player
# or: pnpm --filter @richpods/player dev
```

### 4. Website (Nuxt dev server)

See the [website README](website/README.md#local-development) to configure links to the local player and editor.

```bash
pnpm dev:website
# or: pnpm --filter @richpods/website dev
```

### Shared package

The server and Cloud Functions consume compiled TypeScript from `@richpods/shared`. The server builds it on startup. Rebuild it after changing shared TypeScript or before building a function directly.

```bash
pnpm build:shared
# or: pnpm --filter @richpods/shared build
```

## Building

Build individual workspaces from the repository root. Build the shared package before running `build:functions` on a fresh checkout.

```bash
pnpm build:server
pnpm build:editor
pnpm build:player
pnpm build:website
pnpm build:shared
pnpm build:functions   # all cloud-functions/* workspaces
```

To build every workspace at once, run the following command.

```bash
pnpm build:all
```

## Preparing a Cloud Function for manual deployment

The [deployment action](.github/actions/prepare-gcf-deploy/action.yml) builds a standalone package because the function's development dependencies use `workspace:` and `catalog:` references that need the monorepo. For a manual deployment, run the following commands from the repository root after installing dependencies. Choose `check-verifications` or `validate-mp3` for `FUNCTION_NAME`.

```bash
FUNCTION_NAME=check-verifications
pnpm --filter "@richpods/$FUNCTION_NAME..." build
DEPLOY_DIR="$(mktemp -d)"

node - "$FUNCTION_NAME" "$DEPLOY_DIR" <<'NODE'
const fs = require("node:fs");
const [, , name, target] = process.argv;
const source = `./cloud-functions/${name}`;
const { devDependencies, scripts, ...pkg } = require(`${source}/package.json`);
fs.mkdirSync(`${target}/build`);
fs.copyFileSync(`${source}/build/index.js`, `${target}/build/index.js`);
fs.writeFileSync(
    `${target}/package.json`,
    JSON.stringify({ ...pkg, scripts: { start: scripts.start } }, null, 4) + "\n",
);
NODE

(cd "$DEPLOY_DIR" && pnpm install --lockfile-only)
```

After the build and lockfile generation succeed, use the same shell for the deployment command in [Check Verifications](cloud-functions/check-verifications/README.md#deployment) or [Validate MP3](cloud-functions/validate-mp3/README.md#deployment). The temporary directory contains the bundled entry point, production manifest, and standalone lockfile.

## User roles (Firebase custom claims)

Firebase Auth stores the user's role in the `role` custom claim. To set it, replace `FIREBASE_UID` with the user's Firebase UID and choose `editor` or `super_admin`. Pass `none` to remove the claim.

```bash
pnpm build:shared
pnpm --filter @richpods/server set-user-role FIREBASE_UID editor
```

The command requires Firebase Admin credentials in the server workspace. Changes take effect when the client presents a fresh ID token, for example after signing in again.

## Testing

```bash
pnpm test:shared
pnpm test:server
pnpm test:player --run
pnpm --filter @richpods/check-verifications test
```

## Keeping package versions in sync

Shared dependency versions are centralized in `pnpm-workspace.yaml` via the `catalog` map. Workspace packages that should stay aligned use `"catalog:"` in their dependency versions.

When you want to upgrade shared dependencies:

1. Update the version once in `pnpm-workspace.yaml`.
2. Run `pnpm install` at repo root.

## Verification

When an editor imports an episode, the server sets `origin.verified` according to the editor's email verification status for that feed. RichPods created from hosted episodes start with `origin.verified` set to `true`.


## Podcast opt-out

RichPods respects the [PSP-1 `<podcast:locked>` tag](https://github.com/Podcast-Standards-Project/PSP-1-Podcast-RSS-Specification#podcastlocked). If a podcast feed contains `<podcast:locked>yes</podcast:locked>`, the server will reject any attempt to import episodes from that feed. This allows podcast owners to exclude their content from being used with RichPods.


## Open Source Projects used

### Frameworks & Core

* [Vue.js](https://vuejs.org/) — frontend framework for editor, player, and website
* [Nuxt](https://nuxt.com/) — meta-framework for the website
* [Express](https://expressjs.com/) — Node.js server framework
* [GraphQL](https://graphql.org/) — API query language
* [Vite](https://vite.dev/) — frontend build tool
* [pnpm](https://pnpm.io/) — dependency management

### UI & Styling

* [Tailwind CSS](https://tailwindcss.com/) — utility-first CSS framework
* [Headless UI](https://headlessui.com/) — accessible UI components
* [Iconify](https://iconify.design/) — icon framework (Ionicons set) for the editor
* [Heroicons](https://heroicons.com/) — additional UI icons

### Content and Rendering

* [Tiptap](https://tiptap.dev/) — rich text editor
* [MapLibre GL](https://maplibre.org/) — interactive maps
* [Apache ECharts](https://echarts.apache.org/) — charts and data visualization
* [Flicking](https://naver.github.io/egjs-flicking/) — carousel/slideshow component

### Backend & Infrastructure

* [Sharp](https://sharp.pixelplumbing.com/) — image processing
* [DOMPurify](https://github.com/cure53/DOMPurify) — HTML sanitization


## Fonts

The public repository omits the fonts. If `shared/assets/fonts/` already contains them, skip this step. Otherwise, download the fonts below and match the filenames and formats used in [the editor](editor/src/style.css), [the player](player/src/assets/base.scss), and [the website](website/app/assets/styles/base.scss).

| Font | Download | Target directory | License |
|---|---|---|---|
| [Open Sans](https://fonts.google.com/specimen/Open+Sans) | [Google Fonts](https://fonts.google.com/specimen/Open+Sans) | `shared/assets/fonts/` | [SIL Open Font License 1.1](https://openfontlicense.org/) |
| [Playfair Display](https://fonts.google.com/specimen/Playfair+Display) | [Google Fonts](https://fonts.google.com/specimen/Playfair+Display) | `shared/assets/fonts/` | [SIL Open Font License 1.1](https://openfontlicense.org/) |
| [JetBrains Mono](https://www.jetbrains.com/lp/mono/) | [JetBrains](https://www.jetbrains.com/lp/mono/) | `shared/assets/fonts/` | [SIL Open Font License 1.1](https://openfontlicense.org/) |


## Supported by Netidee Call 19

Netidee supported RichPods through Call 19. Read about [our project](https://www.netidee.at/richpodsorg) or check the [application requirements](https://netidee.at/einreichen) for funding your own open source project.

<img src="shared/assets/images/netidee-projekte-w1000.webp" alt="Netidee" width="300" />
