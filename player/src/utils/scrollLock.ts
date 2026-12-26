import { isIosDevice, restorePositionSetting, setPositionFixed } from "./iosScrollLock.ts";

export const SCROLL_LOCK_CLASS = "window-scroll-lock";

export function enableScrollLock() {
    document.body.classList.add(SCROLL_LOCK_CLASS);
    if (isIosDevice) setPositionFixed();
}

export function disableScrollLock() {
    document.body.classList.remove(SCROLL_LOCK_CLASS);
    if (isIosDevice) restorePositionSetting();
}
