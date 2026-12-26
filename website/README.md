# RichPods Website (`@richpods/website`)

Nuxt-based public website for RichPods. It provides the main web presence and links users into the player and editor experiences.

## Local development

Follow the [workspace setup instructions](../README.md#install-dependencies) and start the [GraphQL server](../server/README.md#local-development) for live podcast data.

Run the following command from the repository root, then open [the website](http://localhost:3000/).

```sh
pnpm dev:website
```

The [default configuration](nuxt.config.ts) points to the API on port 4000, the player at `http://localhost:5174/player/{ID}`, and the editor at `http://localhost:5173/editor`. Set `VITE_BASE_PATH=/editor/` in [the editor configuration](../editor/README.md#local-development) to match.

For custom URLs, copy [the example](.env.example) to `website/.env.development` and edit the values. Keep `{ID}` in `NUXT_PUBLIC_PLAYER_URL_PATTERN`. If the editor runs at the site root, set `NUXT_PUBLIC_EDITOR_URL=http://localhost:5173/`. Start Nuxt with the development file explicitly.

```sh
pnpm --filter @richpods/website dev --dotenv .env.development
```
