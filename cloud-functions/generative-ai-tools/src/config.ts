import { parseIntEnv, parseListEnv, requireEnv } from "@richpods/shared/utils/env";

const ONE_MEGABYTE = 1024 * 1024;

const DEFAULT_SUMMARY_MODEL = "gemini-4-hydrogen";
const DEFAULT_CHAPTER_MODEL = "gemini-4-carbon";

const THINKING_LEVELS = {
    LOW: "low",
    MEDIUM: "medium",
    HIGH: "high",
} as const;
type ThinkingLevel = (typeof THINKING_LEVELS)[keyof typeof THINKING_LEVELS];
const DEFAULT_CHAPTER_THINKING_LEVEL: ThinkingLevel = "medium";
const DEFAULT_DISAMBIGUATION_THINKING_LEVEL: ThinkingLevel = "low";
const DEFAULT_SUMMARY_THINKING_LEVEL: ThinkingLevel = "low";

function resolveThinkingLevel(taskEnvKey: string, defaultLevel: ThinkingLevel): ThinkingLevel {
    const raw = process.env[taskEnvKey]?.trim().toUpperCase();
    if (!raw) return defaultLevel;
    if (!Object.hasOwn(THINKING_LEVELS, raw)) {
        throw new Error(`${taskEnvKey} must be one of: ${Object.keys(THINKING_LEVELS).join(", ")}`);
    }
    return THINKING_LEVELS[raw as keyof typeof THINKING_LEVELS];
}

// Chirp transcription (Speech-to-Text v2) uses two models depending on audio
// length. Short audio uses Chirp 3 — newer and higher quality — which emits
// word-level timestamps only up to ~20 minutes. Longer audio uses Chirp 2, which
// supports word-level timestamps with no length-related cap (BatchRecognize
// accepts up to 8h).
// The two models live in different locations: chirp_3 in the `eu` multi-region,
// chirp_2 in the `europe-west4` region — each needs its own regional endpoint.
const DEFAULT_CHIRP3_API_ENDPOINT = "eu-speech.googleapis.com";
const DEFAULT_CHIRP3_LOCATION = "eu";
const DEFAULT_CHIRP3_MODEL = "chirp_3";

const DEFAULT_CHIRP2_API_ENDPOINT = "europe-west4-speech.googleapis.com";
const DEFAULT_CHIRP2_LOCATION = "europe-west4";
const DEFAULT_CHIRP2_MODEL = "chirp_2";

// Audio at or beyond this length is transcribed with Chirp 2; shorter audio uses
// Chirp 3. Both emit word-level timestamps, but 20 minutes is the limit beyond
// which Chirp 3 stops emitting them.
const DEFAULT_CHIRP_WORD_TIMESTAMP_THRESHOLD_SECONDS = (20 * 60) - 5;

/**
 * Resolve the Gemini model for one task: the task-specific override, or the task
 * default.
 */
function resolveModel(taskEnvKey: string, defaultModel: string): string {
    return process.env[taskEnvKey]?.trim() || defaultModel;
}

export const config = {
    geminiApiKey: process.env.GEMINI_API_KEY || "",
    // Google Maps Geocoding API key. Optional: when unset, place suggestions fall
    // back to the model's own (approximate) coordinates instead of authoritative
    // geocoded ones.
    geocodingApiKey: process.env.GOOGLE_MAPS_API_KEY || "",
    chapterModel: resolveModel("GEMINI_CHAPTER_MODEL", DEFAULT_CHAPTER_MODEL),
    chapterThinkingLevel: resolveThinkingLevel(
        "GEMINI_CHAPTER_THINKING_LEVEL",
        DEFAULT_CHAPTER_THINKING_LEVEL,
    ),
    disambiguationThinkingLevel: resolveThinkingLevel(
        "GEMINI_DISAMBIGUATION_THINKING_LEVEL",
        DEFAULT_DISAMBIGUATION_THINKING_LEVEL,
    ),
    // Used to summarize Chirp transcripts (Chirp emits no summary). A cheap, fast
    // model fits.
    summaryModel: resolveModel("GEMINI_SUMMARY_MODEL", DEFAULT_SUMMARY_MODEL),
    summaryThinkingLevel: resolveThinkingLevel(
        "GEMINI_SUMMARY_THINKING_LEVEL",
        DEFAULT_SUMMARY_THINKING_LEVEL,
    ),
    // Short-audio model.
    chirp3: {
        apiEndpoint: process.env.CHIRP3_API_ENDPOINT?.trim() || DEFAULT_CHIRP3_API_ENDPOINT,
        location: process.env.CHIRP3_LOCATION?.trim() || DEFAULT_CHIRP3_LOCATION,
        model: process.env.CHIRP3_MODEL?.trim() || DEFAULT_CHIRP3_MODEL,
    },
    // Long-audio model.
    chirp2: {
        apiEndpoint: process.env.CHIRP2_API_ENDPOINT?.trim() || DEFAULT_CHIRP2_API_ENDPOINT,
        location: process.env.CHIRP2_LOCATION?.trim() || DEFAULT_CHIRP2_LOCATION,
        model: process.env.CHIRP2_MODEL?.trim() || DEFAULT_CHIRP2_MODEL,
    },
    chirpWordTimestampThresholdSeconds: parseIntEnv(
        "CHIRP_WORD_TIMESTAMP_THRESHOLD_SECONDS",
        DEFAULT_CHIRP_WORD_TIMESTAMP_THRESHOLD_SECONDS,
    ),
    maxFileSizeBytes: parseIntEnv("GEMINI_MAX_FILE_SIZE", 30 * ONE_MEGABYTE),
    maxAudioLengthSeconds: parseIntEnv("GEMINI_MAX_AUDIO_LENGTH", 30 * 60),
    allowedMimeTypes: parseListEnv("GEMINI_ALLOWED_MIME_TYPES", ["audio/mpeg"]),
    transcriptBucketName: requireEnv("GCS_TRANSCRIPT_BUCKET_NAME"),
    hostedBucketName: process.env.GCS_HOSTED_BUCKET_NAME || "",
    databaseId: process.env.FIRESTORE_DATABASE_ID || "(default)",
    projectId: process.env.GOOGLE_CLOUD_PROJECT,
};
