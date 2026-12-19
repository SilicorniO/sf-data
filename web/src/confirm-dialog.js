// OK/Cancel dialog drawn inside the page, styled after the browser's native confirm().
// Browser extensions and automation tools can answer window.confirm() without ever showing
// it; this dialog only resolves on a real click or key press in the page.

const ARM_DELAY_MS = 600;

/**
 * Shows `message` and resolves true for OK, false for Cancel or Escape. Cancel has focus,
 * so Enter declines, and OK stays disabled for a moment so the click or key press that
 * opened the dialog cannot also accept it.
 */
export function confirmDialog(message) {
  return new Promise(resolve => {
    const opener = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'confirm-backdrop';
    backdrop.innerHTML = `
      <div class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message">
        <p class="confirm-title" id="confirm-dialog-title"></p>
        <p class="confirm-message" id="confirm-dialog-message"></p>
        <div class="confirm-actions">
          <button type="button" class="button ghost" data-confirm-cancel>Cancel</button>
          <button type="button" class="button primary" data-confirm-ok disabled>OK</button>
        </div>
      </div>`;
    backdrop.querySelector('.confirm-title').textContent = `${location.host} says`;
    backdrop.querySelector('.confirm-message').textContent = message;
    const cancelButton = backdrop.querySelector('[data-confirm-cancel]');
    const okButton = backdrop.querySelector('[data-confirm-ok]');
    const armTimer = setTimeout(() => { okButton.disabled = false; }, ARM_DELAY_MS);

    const close = result => {
      clearTimeout(armTimer);
      document.removeEventListener('keydown', onKeydown, true);
      backdrop.remove();
      opener?.focus?.();
      resolve(result);
    };
    const onKeydown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
      } else if (event.key === 'Tab') {
        // Keep focus on the two buttons while the dialog is open.
        event.preventDefault();
        const next = document.activeElement === cancelButton && !okButton.disabled ? okButton : cancelButton;
        next.focus();
      }
    };

    cancelButton.addEventListener('click', () => close(false));
    okButton.addEventListener('click', () => close(true));
    document.addEventListener('keydown', onKeydown, true);

    document.body.appendChild(backdrop);
    cancelButton.focus();
  });
}
