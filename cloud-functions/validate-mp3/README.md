# Validate MP3 Cloud Function

A Google Cloud Function (Gen2) that validates uploaded MP3 files for the Hosted RichPods feature. It triggers on GCS object finalization in the hosted bucket, parses the MP3 metadata, and writes the validation result to a dedicated `audio_validations` Firestore collection.

## What it does

1. Triggers when a new file is uploaded to the hosted GCS bucket
2. Skips objects whose names do not end in `.mp3` and paths containing `/channel/`
3. Extracts the `episodeId` from the GCS path (`{podcastId}/{episodeId}/{uuid}.mp3`)
4. Checks the object's content type (`audio/mpeg` or `audio/mp3` when present) and size before downloading. The minimum size is 350 KiB and the default maximum is 50 MiB.
5. Checks the downloaded byte count and parses the file with `music-metadata`. When available, duration and bitrate must stay within the configured limits (150 minutes and 256 kbps by default).
6. Writes the result to `audio_validations/{episodeId}`. The document includes `gcsAudioName`, `createdAt`, `status` (`valid` or `invalid`), and `error` (a message or `null`). The fields `audioDurationSeconds`, `audioBitrate`, `audioSampleRate`, and `audioChannels` are `null` when unavailable.
7. Updates `hosted_episodes/{episodeId}` if it exists. For valid files, the update includes the actual byte count. The server handles RichPod creation separately.
8. Deletes the uploaded object if validation fails, including for size, duration, and bitrate violations. Skipped objects remain in the bucket.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GOOGLE_CLOUD_PROJECT` | Yes | — | GCP project ID |
| `FIRESTORE_DATABASE_ID` | No | `(default)` | Firestore database ID |
| `HOSTED_MP3_MAX_FILE_SIZE_BYTES` | No | `52428800` (50 MiB) | Maximum MP3 file size in bytes |
| `HOSTED_MP3_MAX_DURATION_MINUTES` | No | `150` | Maximum MP3 duration in minutes |
| `HOSTED_MP3_MAX_BITRATE_KBPS` | No | `256` | Maximum MP3 bitrate in kbps |

## Local Development

### Prerequisites

Follow the [workspace setup instructions](../../README.md#install-dependencies) and run the commands from the repository root. Use a test bucket and database. The local function writes to Firestore and deletes invalid uploads from Cloud Storage.

Set `GOOGLE_CLOUD_PROJECT` and any overrides from the table in `cloud-functions/validate-mp3/.env.development`. Use shell-compatible assignments because the dev script sources the file. Configure credentials with access to the test bucket and Firestore using one of these methods.

- Set `GOOGLE_APPLICATION_CREDENTIALS` to the path of a service account key file.
- Use Application Default Credentials via `gcloud auth application-default login`.

### Build

```bash
pnpm --filter '@richpods/validate-mp3...' build
```

### Run locally

After the initial build, start the Functions Framework locally.

```bash
pnpm --filter @richpods/validate-mp3 dev
```

The dev script rebuilds the function, loads `.env.development`, and starts the `validateMp3` CloudEvent handler on port 8081.

### Test with a real MP3

1. In a second terminal, set `GCS_HOSTED_BUCKET_NAME` to a test bucket and place `test.mp3` in the current directory. Use a fresh episode ID to avoid overwriting an existing validation.

```bash
EPISODE_ID="$(node -p 'crypto.randomUUID()')"
OBJECT_NAME="test-podcast/$EPISODE_ID/test.mp3"
gcloud storage cp test.mp3 "gs://${GCS_HOSTED_BUCKET_NAME:?Set the test bucket}/$OBJECT_NAME"
```

2. Send a simulated GCS finalize CloudEvent from the same terminal.

```bash
curl -X POST http://localhost:8081 \
  -H "Content-Type: application/cloudevents+json" \
  --data-binary @- <<JSON
  {
    "specversion": "1.0",
    "type": "google.cloud.storage.object.v1.finalized",
    "source": "//storage.googleapis.com/projects/_/buckets/$GCS_HOSTED_BUCKET_NAME",
    "id": "test-event-1",
    "time": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "data": {
      "bucket": "$GCS_HOSTED_BUCKET_NAME",
      "name": "$OBJECT_NAME",
      "size": "$(node -p "require('node:fs').statSync('test.mp3').size")",
      "contentType": "audio/mpeg"
    }
  }
JSON
```

3. Check the function logs and the Firestore document at `audio_validations/$EPISODE_ID`. A fresh ID has no hosted episode document, so the function skips that update.

## Deployment

The GitHub Actions workflow `.github/workflows/deploy-validate-mp3.yml` supports manual runs and configures a Cloud Storage finalization trigger.

For a manual `gcloud` deployment, [prepare the standalone package](../../README.md#preparing-a-cloud-function-for-manual-deployment) with `FUNCTION_NAME=validate-mp3`. In the same shell, set `GOOGLE_CLOUD_PROJECT`, `GCP_CLOUD_FUNCTION_REGION`, `GCS_HOSTED_BUCKET_NAME`, and optionally `FIRESTORE_DATABASE_ID`. The command below uses the project's RichPods server service account for both the function and the trigger.

```bash
gcloud functions deploy validate-mp3 \
    --gen2 \
    --runtime=nodejs26 \
    --project="${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT}" \
    --region="${GCP_CLOUD_FUNCTION_REGION:?Set GCP_CLOUD_FUNCTION_REGION}" \
    --source="${DEPLOY_DIR:?Prepare the standalone package first}" \
    --entry-point=validateMp3 \
    --service-account="richpods-server@$GOOGLE_CLOUD_PROJECT.iam.gserviceaccount.com" \
    --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" \
    --trigger-event-filters="bucket=${GCS_HOSTED_BUCKET_NAME:?Set GCS_HOSTED_BUCKET_NAME}" \
    --trigger-service-account="richpods-server@$GOOGLE_CLOUD_PROJECT.iam.gserviceaccount.com" \
    --set-env-vars="GOOGLE_CLOUD_PROJECT=$GOOGLE_CLOUD_PROJECT,FIRESTORE_DATABASE_ID=${FIRESTORE_DATABASE_ID:-(default)}" \
    --memory=512Mi \
    --timeout=120s \
    --retry
```

If you change the server's MP3 limits, include the same `HOSTED_MP3_MAX_*` values in the function's environment.
