// Offers to install the app on the Home Screen, on phones and tablets only:
//   - Android: an "Install app" button that opens the browser's own install dialog
//   - iPhone and iPad: a tip, because Safari has no install dialog
// Computers get no offer; their browser menu has one. An installed app shows neither.
import { isInstalledApp, isIphoneOrIpad, isPhoneOrTablet } from './device.js';
import { byId } from './page.js';
import { loadSetting, saveSetting } from './settings.js';

const TIP_HIDDEN = 'install-tip-hidden';

export function offerInstall() {
  if (isIphoneOrIpad) {
    showInstallTip();
  } else if (isPhoneOrTablet) {
    showInstallButton();
  }
}

function showInstallButton() {
  const button = byId('install-button');
  let installPrompt = null; // The browser's install dialog, kept until the button asks for it.

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // The button offers it instead of a browser banner.
    installPrompt = event;
    button.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    button.hidden = true;
  });

  button.addEventListener('click', () => {
    // A dialog can be shown only once. The browser sends a new event if it may ask again.
    installPrompt?.prompt();
    installPrompt = null;
    button.hidden = true;
  });
}

function showInstallTip() {
  if (isInstalledApp() || loadSetting(TIP_HIDDEN) !== null) {
    return;
  }
  const tip = byId('install-tip');
  tip.hidden = false;
  byId('install-tip-close').addEventListener('click', () => {
    tip.hidden = true;
    saveSetting(TIP_HIDDEN, 'true');
  });
}
