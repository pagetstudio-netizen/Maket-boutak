export const ACTION_TOAST_DURATION_MS = 3600;

let activeHandler = null;
const pendingDialogs = [];
let lastResultSignature = '';
let lastResultAt = 0;

export function isRepeatedActionResult(dialog, now = Date.now(), windowMs = 1600) {
  const signature = [dialog.title, dialog.message, dialog.icon, dialog.tone].join('\u0000');
  if (signature === lastResultSignature && now - lastResultAt < windowMs) return true;
  lastResultSignature = signature;
  lastResultAt = now;
  return false;
}

export function registerActionFeedbackHandler(handler) {
  activeHandler = handler;
  while (pendingDialogs.length && activeHandler) activeHandler(pendingDialogs.shift());
  return () => {
    if (activeHandler === handler) activeHandler = null;
  };
}

export function openActionFeedback(dialog) {
  if (activeHandler) activeHandler(dialog);
  else if (dialog.kind === 'confirm') pendingDialogs.push(dialog);
}
