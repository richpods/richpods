# RichPods Server (`@richpods/server`)

Node.js/TypeScript backend for RichPods. It provides the GraphQL API used by `editor`, `player`, and `website`, plus background jobs and upload endpoints.

## Local development

Follow the [workspace setup instructions](../README.md#install-dependencies). From the repository root, copy the example once if you don't already have a development file.

```sh
cp -n server/.env.example server/.env.development
```

Fill in the API URL, Google Cloud project, bucket names, credentials, and Postmark settings in `server/.env.development`. The server checks that it can sign a hosted upload policy on startup. See [signing requirements](#signing-requirements).

To use all three local frontends, set the following values in that file.

```dotenv
API_BASE_URL=http://localhost:4000
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173,http://localhost:5174
```

The server loads `.env` by default. Set `DOTENV_CONFIG_PATH` relative to the server workspace to use the development file.

```sh
DOTENV_CONFIG_PATH=.env.development pnpm dev:server
```

Open [the GraphQL explorer](http://localhost:4000/) in development. Send GraphQL requests to [the API endpoint](http://localhost:4000/graphql).

## Privileged roles

Users with a privileged Firebase Auth `role` claim bypass image upload rate limits,
upload quotas, and feed verification requirements for slideshow and poll chapters.
GraphQL rate limits still apply.

Hosted podcasts are only available to privileged users. The role is re-checked
on every request that creates, edits, publishes, locks or deletes hosted
content, including the generic RichPod mutations when they target a hosted
RichPod. Removing the role claim therefore freezes the user's existing hosted
RichPods until the role is restored or the content is transferred.

The list is defined in `@richpods/shared/utils/roles` (`PRIVILEGED_ROLES`).
To change which roles are privileged, edit that file — see the
[shared package README](../shared/README.md#privileged-roles) for details.

## Hosted bucket CORS

The hosted podcast bucket needs CORS configured for browser-based POST uploads via signed policies. Set `GCS_HOSTED_BUCKET_NAME` in your shell and apply the configuration from the repository root.

```sh
gcloud storage buckets update "gs://${GCS_HOSTED_BUCKET_NAME:?Set the hosted bucket}" --cors-file=server/hosted-bucket-cors.json
```

This is also run automatically during server deployment (see `.github/workflows/deploy_server.yml`).

Include every origin that hosts the editor in both allowlists.

- `CORS_ALLOWED_ORIGINS` controls which browser origins may call the server API.
- `server/hosted-bucket-cors.json` controls which browser origins may `POST` the signed upload policy to Google Cloud Storage.

If an editor origin is missing from the bucket configuration, the server can create the episode successfully while the browser's upload to Cloud Storage fails with a CORS error.

## Hosted episode uploads

The server generates a **signed POST policy** so the browser can upload hosted
episode MP3s directly to Google Cloud Storage using `multipart/form-data`.

### How it works

1. The editor calls `POST /api/v1/hosted/podcast/:podcastId/episode/create` with
   the declared `audioByteSize`.
2. The server validates the size against the configured min/max limits, creates the
   episode document in Firestore, and calls `generateSignedPostPolicyV4` to produce
   a signed upload policy.
3. The policy requires `audio/mpeg` and sets a `content-length-range` from the minimum
   file size to the maximum file size plus 16 KiB for multipart fields and headers.
4. The server returns `{ episodeId, gcsAudioName, uploadPolicy: { url, fields } }`.
5. The browser builds a `FormData` with all policy `fields` plus the MP3 file (as
   the last field) and POSTs it to `uploadPolicy.url`.
6. After upload, the [MP3 validation function](../cloud-functions/validate-mp3/README.md)
   checks the actual file size and audio metadata and writes the result to Firestore.
   The browser polls the server for the outcome.

### Signing requirements

`generateSignedPostPolicyV4` needs to sign the policy. When
`GOOGLE_APPLICATION_CREDENTIALS` points to a service account key file, signing
works out of the box. If production uses metadata-based Application Default
Credentials (no key file), the service account needs
`roles/iam.serviceAccountTokenCreator` on itself.

### Upload limits

Upload limits are exposed to the editor via the `instanceInfo.hosting` GraphQL
query so the client can validate before uploading. The server-side defaults are:

| Limit | Default | Environment variable |
|---|---|---|
| Min file size | 350 KiB | — (hardcoded) |
| Max file size | 50 MiB | `HOSTED_MP3_MAX_FILE_SIZE_BYTES` |
| Max duration | 150 min | `HOSTED_MP3_MAX_DURATION_MINUTES` |
| Max bitrate | 256 kbps | `HOSTED_MP3_MAX_BITRATE_KBPS` |

## Request size limits

The JSON body parser (`express.json()`) limits JSON requests to **2 MiB** by default
on all routes, including `/graphql`. Multer handles multipart image uploads with
separate limits. Browsers upload hosted MP3s directly to Cloud Storage.

Override the default via the `JSON_BODY_LIMIT_BYTES` environment variable (in
bytes, minimum 100,000).

## GraphQL access control and rate limits

Unauthenticated callers can query public RichPods and hosted podcasts and use
`signUp`, `signIn`, and `signInWithGoogle`. The [public field list](src/middleware/graphql-security.ts)
defines these operations. The server rejects field aliases and disables schema
introspection in production.

Every request counts against the per-IP limit. Signed-in users also have a
per-user limit. Exceeding either limit returns HTTP 429 with `Retry-After`.
See [the example configuration](.env.example) for `GRAPHQL_RATE_LIMIT_PER_USER`,
`GRAPHQL_RATE_LIMIT_PER_IP`, and `TRUST_PROXY_HOPS`.

## Upload quota caveats

Current upload quota enforcement is best-effort and has two known limitations:

1. Quota check and upload record write are separate steps, so concurrent uploads
   can temporarily exceed strict quota limits.
2. Quota cache is process-local (`Map` in memory), so multiple server instances
   can have temporarily diverging quota views until cache refresh.
