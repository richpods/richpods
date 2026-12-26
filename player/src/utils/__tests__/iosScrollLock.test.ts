import { describe, expect, it } from "vitest";
import { detectIosDevice } from "../iosScrollLock.ts";

const IPHONE_SAFARI =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const MAC_SAFARI = IPAD_DESKTOP;
const ANDROID_CHROME =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36";

describe("detectIosDevice", () => {
    it("detects iPhone", () => {
        expect(
            detectIosDevice({ userAgent: IPHONE_SAFARI, platform: "iPhone", maxTouchPoints: 5 }),
        ).toBe(true);
    });

    it("detects iPad in desktop mode via touch points", () => {
        expect(
            detectIosDevice({ userAgent: IPAD_DESKTOP, platform: "MacIntel", maxTouchPoints: 5 }),
        ).toBe(true);
    });

    it("does not flag a Mac without touch", () => {
        expect(
            detectIosDevice({ userAgent: MAC_SAFARI, platform: "MacIntel", maxTouchPoints: 0 }),
        ).toBe(false);
    });

    it("does not flag Android", () => {
        expect(
            detectIosDevice({
                userAgent: ANDROID_CHROME,
                platform: "Linux armv81",
                maxTouchPoints: 5,
            }),
        ).toBe(false);
    });

    it("returns false without a navigator", () => {
        expect(detectIosDevice(null)).toBe(false);
    });
});
