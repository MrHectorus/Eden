const pendingCloses = new WeakMap();

/**
 * Reverse a pending fade when a dialog is shown again.
 * @param {HTMLElement} dialog A native dialog or a wrapper containing the panel and backdrop.
 */
export function cancelDialogFadeOut(dialog) {
    pendingCloses.delete(dialog);
    dialog.removeAttribute('data-dialog-fade-closing');
}

/**
 * Fade out an element with the large-dialog-fade class before dismissing it.
 * @param {HTMLElement} dialog The element that fades out.
 * @param {() => void} dismiss The dialog's existing dismissal operation.
 * @returns {Promise<void>} Resolves when dismissed or when the fade is superseded.
 */
export async function fadeOutDialog(dialog, dismiss) {
    const pending = pendingCloses.get(dialog);
    if (pending) return pending;

    dialog.setAttribute('data-dialog-fade-closing', '');
    const transitions = dialog.getAnimations().filter(animation => animation.transitionProperty === 'opacity');
    function finish() {
        try {
            dismiss();
        } finally {
            cancelDialogFadeOut(dialog);
        }
    }

    if (!transitions.length) return finish();

    const closing = Promise.allSettled(transitions.map(animation => animation.finished)).then(() => {
        if (pendingCloses.get(dialog) === closing) finish();
    });
    pendingCloses.set(dialog, closing);
    return closing;
}
