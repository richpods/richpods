import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors, { CorsOptions } from "cors";
import { ruruHTML } from "ruru/server";
import { createHandler } from "graphql-http/lib/use/express";
import fs from "node:fs";
import { buildSchema, NoSchemaIntrospectionCustomRule } from "graphql";
import { JSONResolver, GraphQLGeoJSON } from "graphql-scalars";
import { createResolvers } from "./resolvers.js";
import { createAuthContext } from "./middleware/auth.js";
import {
    createMaxDepthRule,
    createNoAliasesRule,
    createPublicFieldsOnlyRule,
    maskSystemErrors,
    PUBLIC_ROOT_FIELDS,
    requireAuthForPrivateRootFields,
} from "./middleware/graphql-security.js";
import {
    enforceGraphqlIpRateLimit,
    enforceGraphqlUserRateLimit,
    isAuthenticated,
} from "./middleware/graphql-rate-limit.js";
import { uploadRouter } from "./routes/upload.router.js";
import { hostedRouter } from "./routes/hosted.router.js";
import { ogRouter } from "./routes/og.router.js";
import { audioRouter } from "./routes/audio.router.js";
import { parseIntEnv } from "@richpods/shared/utils/env";
import { hostingConfig } from "./config/hosting.js";
import { graphqlConfig } from "./config/graphql.js";
import { proxyConfig } from "./config/proxy.js";
import { verifySigningCapability } from "./services/hosted-storage.service.js";

// Validate required environment variables at startup
const requiredEnvVars = [
    "API_BASE_URL",
    "GCS_BUCKET_NAME",
    "GCS_TRANSCRIPT_BUCKET_NAME",
    "GCS_UPLOAD_BUCKET_NAME",
    "GCS_HOSTED_BUCKET_NAME",
    "GOOGLE_CLOUD_PROJECT",
    "POSTMARK_SERVER_TOKEN",
    "POSTMARK_FROM_EMAIL",
];

const missingEnvVars = requiredEnvVars.filter((envVar) => !process.env[envVar]);

if (missingEnvVars.length > 0) {
    console.error("❌ Missing required environment variables:");
    missingEnvVars.forEach((envVar) => {
        console.error(`   - ${envVar}`);
    });
    console.error("\nPlease set these environment variables and restart the server.");
    process.exit(1);
}

const schema = buildSchema(fs.readFileSync(new URL("../schema.graphql", import.meta.url), "utf8"));

function readPackageVersion(relativePath: string): string {
    try {
        const pkg = JSON.parse(fs.readFileSync(new URL(relativePath, import.meta.url), "utf8"));
        return pkg.version;
    } catch {
        return "unknown";
    }
}

function readBuildCommitHash(): string {
    try {
        const info = JSON.parse(
            fs.readFileSync(new URL("../build-info.json", import.meta.url), "utf8"),
        );
        return info.commitHash;
    } catch {
        return process.env.COMMIT_HASH ?? "unknown";
    }
}

const instanceInfo = {
    version: readPackageVersion("../../../package.json"),
    serverVersion: readPackageVersion("../../package.json"),
    commitHash: readBuildCommitHash(),
    hosting: {
        mp3MinFileSizeBytes: hostingConfig.mp3MinFileSizeBytes,
        mp3MaxFileSizeBytes: hostingConfig.mp3MaxFileSizeBytes,
        mp3MaxDurationMinutes: hostingConfig.mp3MaxDurationMinutes,
        mp3MaxBitrateKbps: hostingConfig.mp3MaxBitrateKbps,
    },
};
const app = express();

// Without this, every request behind Cloud Run's proxy would share the proxy's
// IP and the per-IP rate limits would collapse into a single bucket.
app.set("trust proxy", proxyConfig.trustProxyHops);

const isProduction = process.env.NODE_ENV === "production";

const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

// Reflecting arbitrary origins while credentials are allowed would let any
// website make credentialed cross-origin requests — refuse to start that way.
if (isProduction && allowedOrigins.includes("*")) {
    console.error(
        '❌ CORS_ALLOWED_ORIGINS must list explicit origins in production; "*" is not allowed.',
    );
    process.exit(1);
}

const corsOptions: CorsOptions = {
    origin: (
        origin: string | undefined,
        callback: (err: Error | null, allow?: boolean) => void,
    ) => {
        if (!origin) {
            callback(null, true);
            return;
        }

        if (allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
        }

        callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
    maxAge: 86400,
};

app.use(cors(corsOptions));

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof Error && err.message === "Not allowed by CORS") {
        res.status(403).json({ error: "Origin not allowed" });
        return;
    }
    next(err as Error);
});

// JSON body size limit applies to all routes including /graphql.
// File uploads use Multer with their own per-route limits.
const jsonBodyLimitBytes = parseIntEnv("JSON_BODY_LIMIT_BYTES", 2 * 1024 * 1024, {
    min: 100_000,
});
app.use(express.json({ limit: jsonBodyLimitBytes }));

app.use("/api/v1/upload", uploadRouter);
app.use("/api/v1/hosted", hostedRouter);
app.use("/api/v1/og", ogRouter);
app.use("/api/v1/audio", audioRouter);

const graphqlValidationRules = [
    createMaxDepthRule(graphqlConfig.maxDepth),
    createNoAliasesRule(),
    ...(isProduction ? [NoSchemaIntrospectionCustomRule] : []),
];
const publicFieldsOnlyRule = createPublicFieldsOnlyRule(PUBLIC_ROOT_FIELDS);

app.all("/graphql", async (req, res, next) => {
    if (!(await enforceGraphqlIpRateLimit(req, res))) {
        return;
    }

    const auth = await createAuthContext(req);
    if (!(await enforceGraphqlUserRateLimit(auth, res))) {
        return;
    }

    const authenticated = isAuthenticated(auth);
    const handler = createHandler({
        schema,
        validationRules: authenticated
            ? graphqlValidationRules
            : [...graphqlValidationRules, publicFieldsOnlyRule],
        formatError: isProduction ? maskSystemErrors : (error) => error,
        rootValue: requireAuthForPrivateRootFields(
            {
                ...createResolvers(req, auth),
                instanceInfo: () => instanceInfo,
                // Add scalar resolvers
                JSON: JSONResolver,
                GeoJSON: GraphQLGeoJSON,
            },
            authenticated,
            PUBLIC_ROOT_FIELDS,
        ),
    });
    return handler(req, res, next);
});

if (!isProduction) {
    app.get("/", (_req, res) => {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(ruruHTML({ endpoint: "/graphql" }));
    });
}

try {
    await verifySigningCapability();
} catch (error) {
    console.error("❌ GCS signing capability check failed:", error);
    process.exit(1);
}

app.listen(4000, () => {
    console.log("🚀 Running GraphQL at http://localhost:4000/graphql");
});
