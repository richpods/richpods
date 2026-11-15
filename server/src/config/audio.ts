import { parseIntEnv } from "@richpods/shared/utils/env";

export const audioConfig = {
    rateLimitPerIpPerMinute: parseIntEnv("AUDIO_RATE_LIMIT_PER_IP", 30, { min: 1 }),
};
