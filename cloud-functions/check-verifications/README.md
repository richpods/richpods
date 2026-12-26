# Check Verifications Cloud Function

This Gen2 HTTP function rechecks podcast ownership against the current RSS feed. Each invocation checks all verified records. Daily runs require a separate scheduled HTTP request.

## What it does

1. Queries all Firestore verification documents with state `verified`.
2. Groups verifications by feed URL to avoid redundant fetches.
3. Reads `itunes:email` from the channel or, as a fallback, its `itunes:owner`.
4. Keeps all of a user's verifications for that feed if at least one stored email matches, ignoring case and surrounding whitespace.
5. Marks the other records as `failed`. If the feed is unreachable, invalid, locked, or lacks a valid email address, all verified records for that feed fail.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GOOGLE_CLOUD_PROJECT` | Yes | — | GCP project ID |
| `FIRESTORE_DATABASE_ID` | No | `(default)` | Firestore database ID |

## Local Development

Follow the [workspace setup instructions](../../README.md#install-dependencies) and run these commands from the repository root.

### Build

```bash
pnpm --filter '@richpods/check-verifications...' build
```

### Test

```bash
pnpm --filter @richpods/check-verifications test
```

### Run locally

Use a test project and credentials with Firestore access. The local handler writes to the configured database and can revoke verifications. Export `GOOGLE_CLOUD_PROJECT` and, for a named database, `FIRESTORE_DATABASE_ID` in your shell. Start the Functions Framework after building.

```bash
pnpm --filter @richpods/check-verifications start
```

Trigger a check from another terminal.

```bash
curl -X POST http://localhost:8080
```

## Deployment

The GitHub Actions workflow `.github/workflows/deploy-check-verifications.yml` supports manual runs and deploys an authenticated HTTP endpoint.

For a manual `gcloud` deployment, [prepare the standalone package](../../README.md#preparing-a-cloud-function-for-manual-deployment) with `FUNCTION_NAME=check-verifications`. In the same shell, set `GOOGLE_CLOUD_PROJECT`, `GCP_CLOUD_FUNCTION_REGION`, and optionally `FIRESTORE_DATABASE_ID`. The command below uses the project's RichPods server service account.

```bash
gcloud functions deploy check-verifications \
    --gen2 \
    --runtime=nodejs26 \
    --project="${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT}" \
    --region="${GCP_CLOUD_FUNCTION_REGION:?Set GCP_CLOUD_FUNCTION_REGION}" \
    --source="${DEPLOY_DIR:?Prepare the standalone package first}" \
    --entry-point=checkVerifications \
    --service-account="richpods-server@$GOOGLE_CLOUD_PROJECT.iam.gserviceaccount.com" \
    --trigger-http \
    --no-allow-unauthenticated \
    --set-env-vars="GOOGLE_CLOUD_PROJECT=$GOOGLE_CLOUD_PROJECT,FIRESTORE_DATABASE_ID=${FIRESTORE_DATABASE_ID:-(default)}" \
    --memory=512Mi \
    --timeout=540s \
    --min-instances=0 \
    --max-instances=1
```
