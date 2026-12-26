'use strict';

// Registers the service worker (sw.js: the app opens without a connection) and, on phones
// and tablets only, offers to install the app on the Home Screen:
//   - Android: an "Install app" button that opens the browser's own install dialog
//   - iPhone and iPad: a tip, because Safari has no install dialog
// Computers get no offer; their browser menu has one. An installed app shows neither.
(() => {
  const TIP_HIDDEN = 'image2text.install-tip-hidden';
  const installButton = document.getElementById('install-button');
  const installTip = document.getElementById('install-tip');
  const installTipClose = document.getElementById('install-tip-close');

  // iPadOS presents itself as a Mac, but a Mac has no touch screen.
  const isIphoneOrIpad =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isPhoneOrTablet = isIphoneOrIpad || /Android|Mobi/i.test(navigator.userAgent);

  let installPrompt = null; // The browser's install dialog, kept until the button asks for it.

  if (isPhoneOrTablet) {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault(); // The button offers it instead of a browser banner.
      installPrompt = event;
      installButton.hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      installPrompt = null;
      installButton.hidden = true;
    });

    installButton.addEventListener('click', () => {
      // A dialog can be shown only once. The browser sends a new event if it may ask again.
      installPrompt?.prompt();
      installPrompt = null;
      installButton.hidden = true;
    });
  }

  if (isIphoneOrIpad && !isInstalledApp() && loadSetting(TIP_HIDDEN) === null) {
    installTip.hidden = false;
    installTipClose.addEventListener('click', () => {
      installTip.hidden = true;
      saveSetting(TIP_HIDDEN, 'true');
    });
  }

  if ('serviceWorker' in navigator) {
    // After the page has loaded, so saving files does not slow down the first visit.
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((error) => {
        console.warn('The app works, but not offline.', error);
      });
    });
  }
})();
