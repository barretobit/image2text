// The few choices this browser remembers. No image, recording or text is ever stored.
const PREFIX = 'image2text.'; // Other apps on the same address share this storage.

// Storage can be blocked (private windows, strict settings); the app then just forgets.
export function loadSetting(name) {
  try {
    return localStorage.getItem(PREFIX + name);
  } catch {
    return null;
  }
}

export function saveSetting(name, value) {
  try {
    localStorage.setItem(PREFIX + name, value);
  } catch {
    // Not remembered this time, nothing else changes.
  }
}
