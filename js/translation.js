// The translation pane. Translation follows the text by itself: a new read, an edit or
// another language starts it, and the result streams in sentence by sentence.
import { LANGUAGES, LANGUAGE_CODES, languageName } from './languages.js';
import { byId, copyText, createStatus, percent, toMegabytes } from './page.js';
import { loadSetting, saveSetting } from './settings.js';

const AUTO = 'auto';
const OFF = '';

const targetSelect = byId('target-language');
const autoOption = byId('auto-target');
const translation = byId('translation');
const copyButton = byId('copy-translation-button');
const setStatus = createStatus(byId('translate-status'));

let source = { text: '', language: LANGUAGE_CODES[0] };
let worker = null; // Loads Transformers.js the first time it is needed.
let requestId = 0; // Number of the newest request; answers to older ones are ignored.
let isTranslating = false;

// Translates a text. Without one, it gets the model ready for the text to come.
export function updateTranslation(text, language) {
  source = { text: text.trim(), language };
  const autoTarget = LANGUAGES[language].autoTarget;
  autoOption.textContent = `Auto: ${languageName(autoTarget)}`;
  const target = targetSelect.value === AUTO ? autoTarget : targetSelect.value;

  requestId += 1;
  isTranslating = false;
  if (target === OFF) {
    stopWorker(); // Also stops a download, and gives the memory of the models back.
    showResult('', '');
  } else if (target === language) {
    worker?.postMessage({ type: 'cancel', id: requestId });
    showResult('', source.text && `The text is already in ${languageName(target)}.`);
  } else {
    isTranslating = source.text !== '';
    if (isTranslating) {
      setStatus('Translating…');
    } else {
      showResult('', '');
    }
    getWorker().postMessage({ id: requestId, type: isTranslating ? 'translate' : 'prepare', text: source.text, from: language, to: target });
  }
  updateCopyButton();
}

function showResult(text, message, options) {
  translation.value = text;
  setStatus(message, options);
}

function updateCopyButton() {
  copyButton.disabled = isTranslating || translation.value === '';
}

// ---------- The worker ----------

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('workers/translate-worker.js', import.meta.url), { type: 'module' });
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onWorkerError);
  }
  return worker;
}

function stopWorker() {
  worker?.terminate();
  worker = null; // A new one is made on the next request.
}

function onMessage({ data }) {
  if (data.id !== requestId) {
    return; // An answer to an older request.
  }
  switch (data.type) {
    case 'loading':
      setStatus('Loading model…');
      break;
    case 'download':
      setStatus(data.models > 1 ? `Loading model ${data.model} of ${data.models}…` : 'Loading model…', {
        detail: `${toMegabytes(data.loaded)} / ${toMegabytes(data.total)} MB`,
        progress: data.loaded / data.total,
      });
      break;
    case 'loaded':
      setStatus(isTranslating ? 'Translating…' : 'Ready.');
      break;
    case 'partial':
      showResult(data.text, 'Translating…', { detail: percent(data.done / data.total), progress: data.done / data.total });
      break;
    case 'result':
      isTranslating = false;
      showResult(data.text, 'Done.');
      break;
    case 'error':
      isTranslating = false;
      showResult('', problemMessage(data.phase), { isError: true });
      break;
  }
  updateCopyButton();
}

function problemMessage(phase) {
  if (phase === 'translating') {
    return 'Could not translate this text.';
  }
  return navigator.onLine
    ? 'Could not load the model. Check your connection.'
    : 'You are offline, and these languages are not saved on this device.';
}

// Fires when the worker itself fails, for example when the library did not load.
function onWorkerError(event) {
  console.error(event.message || 'The translation worker failed.');
  stopWorker();
  isTranslating = false;
  showResult('', 'Could not load the translator. Check your connection.', { isError: true });
  updateCopyButton();
}

// ---------- Controls ----------

for (const code of LANGUAGE_CODES) {
  targetSelect.add(new Option(languageName(code), code));
}

const savedTarget = loadSetting('target');
if ([...targetSelect.options].some(({ value }) => value === savedTarget)) {
  targetSelect.value = savedTarget;
}

targetSelect.addEventListener('change', () => {
  saveSetting('target', targetSelect.value);
  updateTranslation(source.text, source.language);
});
translation.addEventListener('input', updateCopyButton);
copyButton.addEventListener('click', () => copyText(translation, setStatus));
