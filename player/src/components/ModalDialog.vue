<template>
    <dialog
        :aria-labelledby="headingId"
        class="modal-dialog"
        ref="dialog"
        @close="disableScrollLock"
    >
        <slot name="closeButton">
            <form method="dialog">
                <button class="close-button">{{ t("common.close") }}</button>
            </form>
        </slot>
        <div class="modal-dialog-body">
            <slot />
        </div>
    </dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import { disableScrollLock, enableScrollLock } from "../utils/scrollLock.ts";

const headingId = `dialog-heading-${Math.floor(Math.random() * 100)}`;
const dialog = useTemplateRef("dialog");
const { t } = useI18n();

function toggle() {
    if (!dialog.value) return;

    if (dialog.value.open) {
        dialog.value.close();
    } else {
        dialog.value.showModal();
        enableScrollLock();
    }
}

onBeforeUnmount(() => {
    if (dialog.value?.open) disableScrollLock();
});

function close() {
    if (dialog.value) {
        dialog.value.close();
    }
}

defineExpose({
    toggle,
    close,
});
</script>

<style scoped lang="scss">
.modal-dialog {
    &::backdrop {
        background-color: var(--richpod-overlay-backdrop);
        backdrop-filter: blur(2px);
    }

    width: 100%;
    max-width: min(calc(100vw - 20px), calc(var(--richpod-app-max-width) - 80px));
    min-height: 25dvh;
    background: var(--richpod-overlay-background-color);
    border: none;
    border-radius: 11px;
    box-shadow: 0 3px 6px #00000029;
    overflow: hidden;
    overscroll-behavior: contain;
    padding: 0;

    &[open] {
        display: flex;
        flex-direction: column;
    }

    .close-button {
        appearance: none;
        position: absolute;
        top: 6px;
        right: 6px;
        z-index: 1;
        background-color: transparent;
        background-image: url("../assets/images/icon_close.svg");
        background-size: contain;
        width: 22px;
        height: 22px;
        border: none;
        border-radius: 50%;
        text-indent: -9999rem;
    }
}

.modal-dialog-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 1em;
}
</style>
