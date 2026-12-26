type BodyPosition = {
    position: string;
    top: string;
    left: string;
    right: string;
    bottom: string;
};

type NavigatorHints = Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints">;

export function detectIosDevice(nav: NavigatorHints | null): boolean {
    if (!nav) return false;
    if (/iP(ad|hone|od)/.test(nav.userAgent)) return true;

    const isMacLike = /Macintosh/.test(nav.userAgent) || nav.platform === "MacIntel";
    return isMacLike && nav.maxTouchPoints > 1;
}

export const isIosDevice = detectIosDevice(typeof window !== "undefined" ? window.navigator : null);

let previousBodyPosition: BodyPosition | null = null;

function readBodyPosition(): BodyPosition {
    const { position, top, left, right, bottom } = document.body.style;
    return { position, top, left, right, bottom };
}

function applyBodyPosition(bodyPosition: BodyPosition) {
    Object.assign(document.body.style, bodyPosition);
}

function compensateBottomBar(scrollY: number, innerHeightBeforeLock: number) {
    const bottomBarHeight = innerHeightBeforeLock - window.innerHeight;
    if (bottomBarHeight && scrollY >= innerHeightBeforeLock) {
        document.body.style.top = `${-(scrollY + bottomBarHeight)}px`;
    }
}

export function setPositionFixed() {
    window.requestAnimationFrame(() => {
        if (previousBodyPosition !== null) return;

        previousBodyPosition = readBodyPosition();
        const { scrollY, scrollX, innerHeight } = window;
        applyBodyPosition({
            position: "fixed",
            top: `${-scrollY}px`,
            left: `${-scrollX}px`,
            right: "0px",
            bottom: "0px",
        });

        setTimeout(
            () => window.requestAnimationFrame(() => compensateBottomBar(scrollY, innerHeight)),
            300,
        );
    });
}

export function restorePositionSetting() {
    if (previousBodyPosition === null) return;

    const y = -parseInt(document.body.style.top, 10);
    const x = -parseInt(document.body.style.left, 10);

    applyBodyPosition(previousBodyPosition);
    window.scrollTo(x, y);
    previousBodyPosition = null;
}
