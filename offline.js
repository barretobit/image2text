// The Offline window: shows what is saved on this device and saves the rest on request.
import { SPEECH_MODEL, isModelSaved, modelSize, modelsFor, saveModel } from './models.js';

const dialog = document.getElementById('offline-dialog');
const packageList = document.getElementById('offline-list');
const appState = document.getElementById('offline-app-state');
const storageText = document.getElementById('offline-storage');

const LANGUAGE_PAIRS = [
  ['en', 'de'],
  ['en', 'fr'],
  ['en', 'it'],
  ['de', 'fr'],
  ['de', 'it'],
  ['fr', 'it'],
];

const packages = [
  { name: 'Dictation, all languages', models: [SPEECH_MODEL] },
  // Both directions. Two pairs can share a model, so saving one can make another smaller.
  ...LANGUAGE_PAIRS.map(([first, second]) => ({
    name: `${languageName(first)} ⇄ ${languageName(second)}`,
    models: [...new Set([...modelsFor(first, second), ...modelsFor(second, first)])],
  })),
].map(addRow);

function addRow({ name, models }) {
  const row = document.createElement('li');
  const label = document.createElement('span');
  const state = document.createElement('span');
  const button = document.createElement('button');
  label.textContent = name;
  state.className = 'offline-state';
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = 'Save';
  button.setAttribute('aria-label', `Save ${name}`);
  row.append(label, state, button);
  packageList.append(row);

  const entry = { models, state, button, saving: false };
  button.addEventListener('click', () => {
    askToKeepStorage();
    save(entry);
  });
  return entry;
}

async function missingModels({ models }) {
  const saved = await Promise.all(models.map(isModelSaved));
  return models.filter((_, index) => !saved[index]);
}

async function updateRow(entry) {
  if (entry.saving) {
    return;
  }
  const missing = await missingModels(entry);
  entry.button.hidden = missing.length === 0;
  entry.state.classList.remove('is-error');
  entry.state.textContent = missing.length === 0 ? 'Saved' : `${toMegabytes(totalSize(missing))} MB`;
}

async function updateAll() {
  await Promise.all(packages.map(updateRow));
  const { usage } = (await navigator.storage?.estimate?.()) ?? {};
  storageText.textContent = usage ? `Uses about ${toMegabytes(usage)} MB on this device.` : '';
}

function totalSize(models) {
  return models.reduce((sum, model) => sum + modelSize(model), 0);
}

async function save(entry) {
  if (entry.saving) {
    return;
  }
  entry.saving = true;
  entry.button.hidden = true;
  entry.state.classList.remove('is-error');
  entry.state.textContent = 'Saving…';
  try {
    const missing = await missingModels(entry);
    const total = totalSize(missing);
    let finished = 0;
    for (const model of missing) {
      await saveModel(model, ({ loaded }) => {
        entry.state.textContent = `${toMegabytes(finished + loaded)} / ${toMegabytes(total)} MB`;
      });
      finished += modelSize(model);
    }
    entry.saving = false;
    await updateAll();
  } catch (error) {
    console.error(error);
    entry.saving = false;
    entry.button.hidden = false;
    entry.state.classList.add('is-error');
    entry.state.textContent = error.name === 'QuotaExceededError' ? 'Not enough space' : 'Download failed';
  }
}

// Browsers may delete saved files when the device runs low on space. This asks them not to.
function askToKeepStorage() {
  navigator.storage?.persist?.().catch(() => {});
}

document.getElementById('offline-button').addEventListener('click', () => {
  dialog.showModal();
  updateAll().catch((error) => {
    console.error(error);
    storageText.textContent = 'This browser does not allow saving files.';
  });
});

// A click beside the window closes it.
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) {
    dialog.close();
  }
});

// ---------- On every visit ----------

// Saves whatever is missing of the app itself: text recognition and the engine that runs
// the models. When everything is there, nothing is downloaded.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data.type === 'packages') {
      appState.textContent = data.saved ? 'Saved' : 'Not saved yet';
    }
  });
  navigator.serviceWorker.ready.then(({ active }) => active.postMessage({ type: 'save-packages' }));
} else {
  appState.textContent = 'Not possible in this browser';
}

// Who installs the app wants it to work offline, so dictation is saved without asking.
// The translation models for the chosen languages are saved by the translator itself.
if (isInstalledApp()) {
  askToKeepStorage();
  if (!navigator.connection?.saveData) {
    save(packages[0]);
  }
}
