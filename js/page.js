// Small helpers for the page that more than one part of the app uses.
import { shortcutKey } from './device.js';

export function byId(id) {
  return document.getElementById(id);
}

// Returns a function that shows a message in a status line.
//   detail    a number that changes often, for example "42%". Screen readers skip it, or
//             they would read out every step.
//   progress  0 to 1, draws the progress line of the pane
export function createStatus(element) {
  const text = document.createElement('span');
  const number = document.createElement('span');
  number.className = 'status-detail';
  number.setAttribute('aria-hidden', 'true');
  element.replaceChildren(text, number);

  return (message, { isError = false, detail = '', progress = 0 } = {}) => {
    if (text.textContent !== message) {
      text.textContent = message;
    }
    number.textContent = detail && ` ${detail}`;
    element.classList.toggle('is-error', isError);
    element.style.setProperty('--progress', progress);
  };
}

export async function copyText(box, setStatus) {
  try {
    await navigator.clipboard.writeText(box.value);
    setStatus('Copied to clipboard.');
  } catch {
    box.focus();
    box.select();
    setStatus(`Copy was blocked. The text is selected, so press ${shortcutKey}+C.`, { isError: true });
  }
}

export function percent(progress) {
  return `${Math.round(progress * 100)}%`;
}

export function toMegabytes(bytes) {
  return Math.round(bytes / 1_000_000);
}
