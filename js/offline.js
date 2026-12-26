// Working without a connection: keeps the app itself on the device, and the Offline window
// shows what else is saved and saves the rest on request.
import { isInstalledApp } from './device.js';
import { LANGUAGE_CODES, languageName } from './languages.js';
import { SPEECH_MODEL, isModelSaved, modelSize, modelsFor, saveModel } from './models.js';
import { byId, toMegabytes } from './page.js';

const dialog = byId('offline-dialog');
const appState = byId('offline-app-state');
const storageText = byId('offline-storage');

let packages = []; // The rows of the window: { models, state, button, isSaving }

export function setUpOffline() {
  packages = [
    { name: 'Dictation, all languages', models: [SPEECH_MODEL] },
    // Both directions. Two pairs can share a model, so saving one can make another smaller.
    ...languagePairs().map(([first, second]) => ({
      name: `${languageName(first)} ⇄ ${languageName(second)}`,
      models: [...new Set([...modelsFor(first, second), ...modelsFor(second, first)])],
    })),
  ].map(addRow);

  byId('offline-button').addEventListener('click', () => {
    dialog.showModal();
    updateAll().catch((error) => {
      console.error(error);
      storageText.textContent = 'This browser does not allow saving files.';
    });
  });

  // A click beside the window closes it. The content fills the dialog element to its edge,
  // so a click on the element itself is outside.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  // After the page has loaded, so saving files does not slow down the first visit.
  window.addEventListener('load', saveApp);

  // Who installs the app wants it to work offline, so dictation is saved without asking.
  // The translation models for the chosen languages are saved by the translator itself.
  if (isInstalledApp()) {
    askToKeepStorage();
    if (!navigator.connection?.saveData) {
      save(packages[0]);
    }
  }
}

// ---------- The app itself ----------

// Registers the service worker (sw.js), which opens the app without a connection. On every
// visit it also saves whatever is missing of text recognition and the engine that runs the
// models. When everything is there, nothing is downloaded.
async function saveApp() {
  try {
    navigator.serviceWorker.addEventListener('message', ({ data }) => {
      if (data.type === 'packages') {
        appState.textContent = data.saved ? 'Saved' : 'Not saved yet';
      }
    });
    await navigator.serviceWorker.register('sw.js');
    const { active } = await navigator.serviceWorker.ready;
    active.postMessage({ type: 'save-packages' });
  } catch (error) {
    console.warn('The app works, but not offline.', error);
    appState.textContent = 'Not possible in this browser';
  }
}

// Browsers may delete saved files when the device runs low on space. This asks them not to.
function askToKeepStorage() {
  navigator.storage?.persist?.().catch(() => {});
}

// ---------- The Offline window ----------

function languagePairs() {
  return LANGUAGE_CODES.flatMap((first, index) => LANGUAGE_CODES.slice(index + 1).map((second) => [first, second]));
}

function addRow({ name, models }) {
  const row = document.createElement('li');
  const label = document.createElement('span');
  const state = document.createElement('span');
  const button = document.createElement('button');
  label.textContent = name;
  state.className = 'offline-state';
  button.type = 'button';
  button.textContent = 'Save';
  button.setAttribute('aria-label', `Save ${name}`);
  row.append(label, state, button);
  byId('offline-list').append(row);

  const entry = { models, state, button, isSaving: false };
  button.addEventListener('click', () => {
    askToKeepStorage();
    save(entry);
  });
  return entry;
}

function showState({ state }, text, isError = false) {
  state.textContent = text;
  state.classList.toggle('is-error', isError);
}

async function updateAll() {
  await Promise.all(packages.map(updateRow));
  const { usage } = (await navigator.storage?.estimate?.()) ?? {};
  storageText.textContent = usage ? `Uses about ${toMegabytes(usage)} MB on this device.` : '';
}

async function updateRow(entry) {
  if (entry.isSaving) {
    return;
  }
  const missing = await missingModels(entry);
  entry.button.hidden = missing.length === 0;
  showState(entry, missing.length === 0 ? 'Saved' : `${toMegabytes(totalSize(missing))} MB`);
}

async function save(entry) {
  if (entry.isSaving) {
    return;
  }
  entry.isSaving = true;
  entry.button.hidden = true;
  showState(entry, 'Saving…');
  try {
    const missing = await missingModels(entry);
    const total = totalSize(missing);
    let finished = 0;
    for (const model of missing) {
      await saveModel(model, ({ loaded }) => {
        showState(entry, `${toMegabytes(finished + loaded)} / ${toMegabytes(total)} MB`);
      });
      finished += modelSize(model);
    }
    entry.isSaving = false;
    await updateAll();
  } catch (error) {
    console.error(error);
    entry.isSaving = false;
    entry.button.hidden = false;
    showState(entry, error.name === 'QuotaExceededError' ? 'Not enough space' : 'Download failed', true);
  }
}

async function missingModels({ models }) {
  const saved = await Promise.all(models.map(isModelSaved));
  return models.filter((_, index) => !saved[index]);
}

function totalSize(models) {
  return models.reduce((sum, model) => sum + modelSize(model), 0);
}
