# RichPods Editor (`@richpods/editor`)

A Vue.js SPA for managing and editing RichPods.

## Local development

Follow the [workspace setup instructions](../README.md#install-dependencies) and start the [GraphQL server](../server/README.md#local-development). From the repository root, copy the example if you don't already have a development file.

```sh
cp -n editor/.env.example editor/.env.development
```

In `editor/.env.development`, fill in the Firebase web app's `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, and `VITE_FIREBASE_PROJECT_ID`. Keep the local GraphQL endpoint and player URL pattern from the example. Set `VITE_BASE_PATH=/editor/` to match the [website](../website/README.md#local-development) links.

```sh
pnpm dev:editor
```

Open [the editor](http://localhost:5173/editor/) with that base path. If you omit `VITE_BASE_PATH`, Vite serves the editor at [the site root](http://localhost:5173/).

## Architecture

- **Vue 3 + TypeScript**: Modern Vue composition API with TypeScript support
- **Vite**: Fast build tool and development server
- **Firebase Auth**: Client-side authentication
- **GraphQL**: API communication using graphql-request
- **Component-based**: Modular components for authentication, profile, and RichPod management

## Auto-Save Architecture

The editor persists RichPod changes through a central save pipeline that is coordinated in
`src/composables/useAutoSave.ts`.

### State and Dirty Tracking

- `src/stores/useRichPodStore.ts` owns the editable `richpod`, `isDirty`, and `activeChapterIndex`.
- Store mutators such as `setTitle`, `setDescription`, `updateCurrentChapter`, `addChapter`,
  `removeChapterAt`, and `setChapters` mark the document dirty.
- Loading a document clears `isDirty`. During editing, a save clears it only if no newer changes arrived during the request.

### Save Pipeline

[RichPodEditor.vue](src/components/RichPodEditor.vue) passes the RichPod ID, session ID, lock state, and lock-loss callback to [useAutoSave](src/composables/useAutoSave.ts).

1. `saveNow()` queues each request behind the previous one using a promise chain.
2. Before each attempt, the editor checks that the document has an ID, has unsaved changes, passes validation, and still holds the edit lock.
3. `attemptSave()` sets the status to `saving` and sends the session ID with the document. A deep watcher tracks edits during the request. If the document changes, the status returns to `idle` and the loop checks whether it can save again.
4. A successful save with no newer edits clears the dirty flag and sets the status to `saved`. After three seconds the status returns to `idle`.
5. A failed save sets the status to `error` and rejects the request. If the server reports a lost lock, the editor calls `lock.notifyLost()` to handle the conflict.

### Auto and Explicit Triggers

- Automatic save trigger:
  - chapter switch (`activeChapterIndex` watcher)
- Explicit save triggers:
  - `Ctrl/Cmd + S` keyboard shortcut in `RichPodEditor.vue`
  - route leave hook (`onBeforeRouteLeave`) awaits `saveNow()`
  - chapter operations such as move/duplicate call `saveNow()`
  - child editors can request an immediate save via DI (`useSaveNow`)

### Child Component Access (`useSaveNow`)

- `RichPodEditor.vue` provides the `saveNow` function using
  `src/composables/useSaveNow.ts` (`provideSaveNow(saveNow)`).
- Descendant components call `useSaveNow()` to execute the same central save pipeline without prop
  drilling.
- Example: `src/components/editor/enclosures/GeoMapEditor.vue` calls `saveNow()` after setting or
  resetting the initial map view (`bbox`).

### Lifecycle and Unload Handling

- `useAutoSave` requests a browser warning through `beforeunload` when the document has unsaved changes.
- `RichPodEditor.vue` calls `disposeAutoSave()` on unmount to remove listeners and clear timers.

## Development Notes

- The alias `@/` resolves to `editor/src/`. Use relative imports in files shared with the player because the player resolves `@/` to its own source directory.
- The editor uses modular Firebase Auth imports. The [workspace catalog](../pnpm-workspace.yaml) pins the SDK version.
- The generated GraphQL client handles profile and RichPod operations. Run `pnpm --filter @richpods/editor codegen` after changing GraphQL operations.
- Components use scoped styles and Tailwind CSS.

## Security

- The GraphQL client includes a Firebase ID token when a user is signed in.
- Zod provides client-side validation feedback. The server validates requests with Joi and enforces access controls.
- The browser can read `VITE_*` values. Keep service account credentials and other secrets on the server.
