# RichPods Shared (`@richpods/shared`)

The editor, player, website, server, and Cloud Functions share code and assets through this package.

## Structure

```
shared/
├── assets/
│   ├── images/     # Logos and other images
│   └── fonts/      # Local font files
├── components/     # Vue components, including icons
├── i18n/           # Language utilities and translations
├── media/          # Feed parsing, MIME types, and media checks
├── public/         # Static files, including map styles
├── tests/          # Unit tests
└── utils/          # Shared TypeScript utilities
```

## Usage

Follow the [workspace setup instructions](../README.md#install-dependencies), including the [font setup](../README.md#fonts) if needed. The frontend aliases point to the source directory. The server and Cloud Functions resolve TypeScript modules through the compiled exports in [package.json](package.json).

Run these commands from the repository root to build and test the package.

```sh
pnpm build:shared
pnpm test:shared
```

### In Editor/Player (Vite)
```javascript
import logo from "@richpods/shared/assets/images/logo-full.svg";
import RipoSpinner from "@richpods/shared/components/RipoSpinner.vue";
```

### In Server (TypeScript)
```typescript
import { resolveLanguage } from "@richpods/shared/i18n/language";
```

## Privileged roles

[utils/roles.ts](utils/roles.ts) defines the roles used by the editor and server.
Privileged users can manage their own hosted podcasts and bypass image upload
rate limits, upload quotas, and feed verification for poll and slideshow chapters.
GraphQL rate limits still apply.

Add or remove roles in `UserRole`. The `normalizeRole` function derives the valid
values from that object and returns `null` for unknown claims. Edit
`PRIVILEGED_ROLES` to change which roles have privileges. Rebuild the package
after changes. To assign an existing role, see [user roles](../README.md#user-roles-firebase-custom-claims).

```typescript
import { isPrivilegedRole } from "@richpods/shared/utils/roles";
```

## Adding New Assets

Place shared images and fonts under `assets/` and import them in the frontends
through `@richpods/shared/assets/`. Add reusable Vue icons to `components/`.
Document any special usage requirements here.
