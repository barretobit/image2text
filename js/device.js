// What kind of device the app runs on.

const isMac = navigator.platform.startsWith('Mac');

// iPadOS presents itself as a Mac, but a Mac has no touch screen.
export const isIphoneOrIpad = /iPhone|iPad|iPod/.test(navigator.userAgent) || (isMac && navigator.maxTouchPoints > 1);

export const isPhoneOrTablet = isIphoneOrIpad || /Android|Mobi/i.test(navigator.userAgent);

// The key a person presses together with C or V.
export const shortcutKey = isMac || isIphoneOrIpad ? '⌘' : 'Ctrl';

// Opened from the Home Screen, not in a browser tab.
export function isInstalledApp() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}
