'use strict';

const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const previewFrame = document.getElementById('preview-frame');
const preview = document.getElementById('preview');
const languageSelect = document.getElementById('language');
const autoLanguageOption = document.getElementById('auto-language');
const statusText = document.getElementById('status');
const output = document.getElementById('output');
const copyButton = document.getElementById('copy-button');
const clearButton = document.getElementById('clear-button');
const targetLanguageSelect = document.getElementById('target-language');
const autoTargetOption = document.getElementById('auto-target');
const translateStatus = document.getElementById('translate-status');
const translation = document.getElementById('translation');
const copyTranslationButton = document.getElementById('copy-translation-button');

// Tesseract language codes and the two-letter codes the translation models use.
const TRANSLATION_LANGUAGES = { eng: 'en', deu: 'de', fra: 'fr', ita: 'it' };

// The Auto translation target: English text goes to German, everything else to English.
const AUTO_TARGET = { en: 'de', de: 'en', fr: 'en', it: 'en' };

// The language choices, and the last language Auto found, are remembered in this
// browser. No image, recording or text is ever stored.
const SETTINGS = {
  language: 'image2text.language',
  translateTo: 'image2text.target',
  detected: 'image2text.detected',
};

// Short, frequent words that belong to one of the four languages only. Words two of
// them share (la, il, des, was, an, on, si, da, ma, come) are left out on purpose.
const LANGUAGE_WORDS = {
  eng: 'the and of to is are be been this that with for you your not have has will can from it at by or which we they there would should please',
  deu: 'der die das und ist nicht ein eine einen dem den mit sich auf für von zu im sie wir ich es auch wird werden oder bitte kann können wurde sind bei aus nach über noch wenn',
  fra: 'le les et est une un du pour pas que qui dans sur avec ne au aux ce cette vous nous sont être été plus par mais ou votre vos elle',
  ita: 'lo gli della delle dei degli che non per con una uno sono è e del al alla nel nella questo questa anche più sul sulla essere stato può tutti ci di',
};
const LANGUAGE_WORD_SETS = Object.fromEntries(
  Object.entries(LANGUAGE_WORDS).map(([language, words]) => [language, new Set(words.split(' '))]),
);
// Letters that only one of the four languages uses.
const LANGUAGE_LETTERS = { deu: /[äöüß]/g, fra: /[êâçœîûë]/g, ita: /[òì]/g };

// Wait after the last keystroke before translating edited text again.
const EDIT_DELAY_MS = 800;

// The OCR engine and its language data are served with the page (see vendor/README.md),
// so reading an image depends on no other site.
const VENDOR = new URL('vendor/', document.baseURI).href;
const OCR_PATHS = {
  workerPath: `${VENDOR}tesseract/worker.min.js`,
  workerBlobURL: false, // Started from its own address, so the service worker can serve it offline.
  corePath: `${VENDOR}tesseract-core/`,
  langPath: `${VENDOR}tessdata`,
};

let worker = null; // Promise of a ready Tesseract worker
let workerLanguage = null;
let currentImage = null;
let busy = false;
const READING_LABEL = 'Reading text…';
let progressLabel = READING_LABEL; // Changes while Auto reads an image a second time.

let detectedLanguage = 'eng'; // Auto reads the next image with this language first.
let detectedThisVisit = false;

let translator = null;
let translationId = 0; // Number of the newest request; answers to older ones are ignored.
let translationPending = false;
let editTimer = 0;

// ---------- OCR ----------

// Reuses one Tesseract worker. Another language re-initializes it, which takes a few
// milliseconds once that language's data is cached. Keeps the promise, so a read that
// starts while the worker is still loading waits for that same worker instead of
// making a second one.
function getWorker(language) {
  if (worker && workerLanguage === language) {
    return worker;
  }

  const previous = worker;
  workerLanguage = language;
  worker = (async () => {
    const existing = await previous?.catch(() => null);
    let engine = existing;
    if (existing) {
      try {
        await existing.reinitialize(language, 1);
      } catch (error) {
        await stopWorker(Promise.resolve(existing));
        throw error;
      }
    } else {
      // errorHandler makes sure a failed download rejects instead of hanging.
      engine = await new Promise((resolve, reject) => {
        Tesseract.createWorker(language, 1, {
          ...OCR_PATHS,
          logger: showProgress,
          errorHandler: reject,
        }).then(resolve, reject);
      });
    }
    // Without a DPI, Tesseract guesses one from the image and often gets it wrong on screenshots.
    await engine.setParameters({ user_defined_dpi: '300' });
    return engine;
  })();
  return worker;
}

// Loads the OCR engine in the background, so the first paste is read straight away.
function warmUpOcr() {
  const loading = getWorker(readingLanguage());
  loading.catch(() => {
    if (worker === loading) {
      resetWorker(); // Offline now: the next read tries again.
    }
  });
}

async function resetWorker() {
  const oldWorker = worker;
  worker = null;
  workerLanguage = null;
  await stopWorker(oldWorker);
}

// Never throws: a worker that already crashed can fail to terminate, and that
// must not hide the real error message from the user.
async function stopWorker(loading) {
  try {
    await (await loading)?.terminate();
  } catch (error) {
    console.warn('Could not stop the old OCR worker.', error);
  }
}

async function readImage(file) {
  if (busy) {
    return; // One image at a time; the select is disabled meanwhile too.
  }

  cancelDictation();
  busy = true;
  currentImage = file;
  output.value = '';
  translation.value = '';
  preloadTranslation(); // The model loads while the image is read.
  showPreview(file);
  setBusyState(true);
  setStatus('Starting…');

  try {
    const firstLanguage = readingLanguage();
    let engine;
    try {
      engine = await getWorker(firstLanguage);
    } catch (error) {
      console.error(error);
      await resetWorker();
      setStatus('Could not load the OCR engine. Check your internet connection and try again.', true);
      return;
    }

    try {
      // Fall back to the original file if the cleanup fails, e.g. an image too big for a canvas.
      const image = await prepareImage(file).catch((error) => {
        console.warn('Image cleanup failed, reading the original instead.', error);
        return file;
      });
      let text = await recognize(engine, image);

      // Auto: the first read is good enough to tell the language, even when accents
      // came out wrong. If it is another language, read again with that one's model,
      // which gets the accents and umlauts right.
      if (isAuto() && text) {
        const found = detectLanguage(text);
        if (found && found !== firstLanguage) {
          progressLabel = `${languageLabel(found)} detected. Reading again…`;
          setStatus(progressLabel);
          try {
            text = await recognize(await getWorker(found), image);
          } catch (error) {
            console.warn('The second read failed, keeping the first one.', error);
            await resetWorker();
          }
        }
        rememberDetected(found ?? firstLanguage);
      }

      output.value = text;
      setStatus(text ? 'Done. Review the text, then copy it.' : 'No text found in this image.');
      translateNow();
    } catch (error) {
      console.error(error);
      await resetWorker();
      setStatus('Could not read this image. Try a PNG or JPG screenshot.', true);
    }
  } finally {
    busy = false;
    progressLabel = READING_LABEL;
    setBusyState(false);
  }
}

async function recognize(engine, image) {
  const { data } = await engine.recognize(image);
  return data.text.trim();
}

// ---------- Language detection ----------

function isAuto() {
  return languageSelect.value === 'auto';
}

// The language the next image is read with first.
function readingLanguage() {
  return isAuto() ? detectedLanguage : languageSelect.value;
}

// The language of the text in the box: as chosen, or in Auto mode as detected from
// the text itself (so hand edits count too), else the last one found.
function textLanguage() {
  if (!isAuto()) {
    return languageSelect.value;
  }
  const found = detectLanguage(output.value);
  if (found) {
    rememberDetected(found);
  }
  return detectedLanguage;
}

// Counts words and letters typical of each language. Returns null when the text is
// too short or too mixed to tell, for example a few menu labels.
function detectLanguage(text) {
  const scores = { eng: 0, deu: 0, fra: 0, ita: 0 };
  const lower = text.toLowerCase();
  for (const word of lower.match(/\p{L}+/gu) ?? []) {
    for (const language in scores) {
      if (LANGUAGE_WORD_SETS[language].has(word)) {
        scores[language] += 1;
      }
    }
  }
  for (const [language, letters] of Object.entries(LANGUAGE_LETTERS)) {
    scores[language] += (lower.match(letters) ?? []).length;
  }

  const [[best, bestScore], [, secondScore]] = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return bestScore >= 2 && bestScore >= secondScore * 1.5 ? best : null;
}

function rememberDetected(language) {
  detectedThisVisit = true;
  if (language !== detectedLanguage) {
    detectedLanguage = language;
    saveSetting(SETTINGS.detected, language);
  }
  updateAutoLabel();
}

// The Auto option shows what it found, for example "Auto: German".
function updateAutoLabel() {
  autoLanguageOption.textContent = detectedThisVisit ? `Auto: ${languageLabel(detectedLanguage)}` : 'Auto-detect';
}

function languageLabel(code) {
  return languageSelect.querySelector(`option[value="${code}"]`).textContent;
}

// ---------- Image cleanup ----------

// Tesseract reads best when letters are at least ~20 px tall, the text is dark on a
// light background, and nothing touches the image edge. Screenshots often break all
// three, so every image is fixed up before reading.
const MAX_CANVAS_PIXELS = 16_000_000; // Stays under the iOS Safari canvas limit.
const BORDER_SIZE = 10;

async function prepareImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width * bitmap.height * 4 <= MAX_CANVAS_PIXELS ? 2 : 1;
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;

  const canvas = document.createElement('canvas');
  canvas.width = width + BORDER_SIZE * 2;
  canvas.height = height + BORDER_SIZE * 2;
  const context = canvas.getContext('2d', { willReadFrequently: true });

  // White first: it becomes the border, and transparent parts of a PNG read as background.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, BORDER_SIZE, BORDER_SIZE, width, height);
  bitmap.close();

  const pixels = context.getImageData(BORDER_SIZE, BORDER_SIZE, width, height);
  makeDarkTextOnLight(pixels.data);
  context.putImageData(pixels, BORDER_SIZE, BORDER_SIZE);
  return canvas;
}

// Turns the pixels gray and flips them when the image is mostly dark (dark mode, terminals).
// shortcut: decides on the whole-image average, so a mixed light/dark screenshot can flip
// the wrong part; decide per region if that shows up in real use.
function makeDarkTextOnLight(data) {
  let totalBrightness = 0;
  for (let index = 0; index < data.length; index += 4) {
    const gray = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
    data[index] = gray;
    totalBrightness += gray;
  }

  const isDark = totalBrightness / (data.length / 4) < 128;
  for (let index = 0; index < data.length; index += 4) {
    const gray = isDark ? 255 - data[index] : data[index];
    data[index] = gray;
    data[index + 1] = gray;
    data[index + 2] = gray;
  }
}

// ---------- Translation ----------

// Translation follows the text by itself: a new read, an edit or another language
// starts it, and the result streams in sentence by sentence. The worker loads
// Transformers.js the first time it is needed.
function getTranslator() {
  if (!translator) {
    translator = new Worker('translate-worker.js', { type: 'module' });
    translator.addEventListener('message', onTranslatorMessage);
    translator.addEventListener('error', onTranslatorError);
  }
  return translator;
}

// Also shows on the Auto option where Auto would translate to, for example "Auto: German".
function currentPair() {
  const from = TRANSLATION_LANGUAGES[textLanguage()];
  const choice = targetLanguageSelect.value;
  autoTargetOption.textContent = `Auto: ${languageName(AUTO_TARGET[from])}`;
  return { from, to: choice === 'auto' ? AUTO_TARGET[from] : choice };
}

// Translates the current text, or clears the translation when there is nothing to do.
function translateNow() {
  clearTimeout(editTimer);
  const text = output.value.trim();
  const { from, to } = currentPair();
  translationId += 1;

  if (!to || !text || from === to) {
    translationPending = false;
    translator?.postMessage({ type: 'cancel', id: translationId });
    translation.value = '';
    setTranslateStatus(to && text ? `The text is already in ${languageName(to)}.` : '');
  } else {
    translationPending = true;
    setTranslateStatus('Translating…');
    getTranslator().postMessage({ type: 'translate', id: translationId, text, from, to });
  }
  updateTranslateControls();
}

// Gets the model for the current pair ready before there is text to translate.
function preloadTranslation() {
  const { from, to } = currentPair();
  translationId += 1;
  translationPending = false;

  if (!to || from === to) {
    translator?.postMessage({ type: 'cancel', id: translationId });
    setTranslateStatus('');
  } else {
    getTranslator().postMessage({ type: 'preload', id: translationId, from, to });
  }
  updateTranslateControls();
}

function onTranslatorMessage({ data }) {
  // Loading progress is shown whichever request started it: it is what the worker is busy with.
  if (data.type === 'loading') {
    setTranslateStatus('Loading model…');
    return;
  }
  if (data.type === 'download') {
    const step = data.models > 1 ? ` ${data.model} of ${data.models}` : '';
    setTranslateStatus(`Loading model${step}… ${toMegabytes(data.loaded)} / ${toMegabytes(data.total)} MB`);
    return;
  }
  if (data.id !== translationId) {
    return; // An answer to an older request.
  }

  if (data.type === 'loaded') {
    setTranslateStatus(translationPending ? 'Translating…' : 'Ready.');
  } else if (data.type === 'partial') {
    translation.value = data.text;
    setTranslateStatus(`Translating… ${Math.round((data.done / data.total) * 100)}%`);
  } else if (data.type === 'result') {
    translation.value = data.text;
    translationPending = false;
    setTranslateStatus('Done.');
  } else if (data.type === 'error') {
    translationPending = false;
    setTranslateStatus(translationProblem(data.phase), true);
  }
  updateTranslateControls();
}

function translationProblem(phase) {
  if (phase === 'translating') {
    return 'Could not translate this text.';
  }
  return navigator.onLine
    ? 'Could not load the model. Check your connection.'
    : 'You are offline, and these languages are not saved on this device.';
}

// Fires when the worker itself fails, for example when the library cannot be
// downloaded. A fresh worker is made on the next request.
function onTranslatorError(event) {
  console.error(event.message || 'The translation worker failed.');
  translator?.terminate();
  translator = null;
  translationPending = false;
  setTranslateStatus('Could not load the translator. Check your connection.', true);
  updateTranslateControls();
}

function languageName(code) {
  return targetLanguageSelect.querySelector(`option[value="${code}"]`).textContent;
}

function toMegabytes(bytes) {
  return Math.round(bytes / 1_000_000);
}

function updateTranslateControls() {
  copyTranslationButton.disabled = translationPending || translation.value.length === 0;
}

function setTranslateStatus(message, isError = false) {
  translateStatus.textContent = message;
  translateStatus.classList.toggle('is-error', isError);
}

// ---------- Settings ----------

// Storage can be blocked (private windows, strict settings); the app then just forgets.
function loadSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered this time, nothing else changes.
  }
}

function hasOption(select, value) {
  return [...select.options].some((option) => option.value === value);
}

// The saved choices, or else Auto for both: detect the language, pick the target by AUTO_TARGET.
function restoreSettings() {
  const language = loadSetting(SETTINGS.language);
  if (language !== null && hasOption(languageSelect, language)) {
    languageSelect.value = language;
  }
  const detected = loadSetting(SETTINGS.detected);
  if (detected !== null && detected in TRANSLATION_LANGUAGES) {
    detectedLanguage = detected;
  }

  const translateTo = loadSetting(SETTINGS.translateTo);
  if (translateTo !== null && hasOption(targetLanguageSelect, translateTo)) {
    targetLanguageSelect.value = translateTo;
  }
}

// ---------- UI helpers ----------

function showProgress({ status, progress }) {
  if (!busy) {
    return;
  }
  if (status === 'recognizing text') {
    setStatus(`${progressLabel} ${Math.round(progress * 100)}%`);
  } else if (progressLabel === READING_LABEL) {
    setStatus('Loading OCR engine…'); // While re-reading, the "detected" message stays.
  }
}

function showPreview(file) {
  if (preview.src) {
    URL.revokeObjectURL(preview.src);
  }
  preview.src = URL.createObjectURL(file);
  previewFrame.hidden = false;
  dropZone.classList.add('has-image');
}

function setBusyState(isBusy) {
  dropZone.classList.toggle('is-scanning', isBusy);
  languageSelect.disabled = isBusy;
  dictateButton.disabled = isBusy;
  updateTextControls();
  updateTranslateControls();
}

function updateTextControls() {
  const isEmpty = busy || output.value.length === 0;
  copyButton.disabled = isEmpty;
  clearButton.disabled = isEmpty;
}

function setStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle('is-error', isError);
}

// Opened from the Home Screen, not in a browser tab.
function isInstalledApp() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

function isImage(file) {
  return Boolean(file) && file.type.startsWith('image/');
}

// ---------- Input: paste, drop, file picker ----------

document.addEventListener('paste', (event) => {
  const items = event.clipboardData ? [...event.clipboardData.items] : [];
  const item = items.find((entry) => entry.kind === 'file' && entry.type.startsWith('image/'));
  const file = item ? item.getAsFile() : null;
  if (!isImage(file)) {
    return; // Normal text paste (for example into the text box) keeps working.
  }
  event.preventDefault();
  readImage(file);
});

// Accept drops anywhere, so a missed drop does not open the image in the tab.
document.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes('Files')) {
    event.preventDefault();
  }
});

// Highlights the image pane while a file is dragged over the page. Counts enter and
// leave events, because they also fire when the pointer moves between child elements.
let dragDepth = 0;

document.addEventListener('dragenter', (event) => {
  if (event.dataTransfer.types.includes('Files')) {
    dragDepth += 1;
    dropZone.classList.add('is-dragging');
  }
});

document.addEventListener('dragleave', (event) => {
  if (event.dataTransfer.types.includes('Files')) {
    dragDepth = Math.max(0, dragDepth - 1);
    dropZone.classList.toggle('is-dragging', dragDepth > 0);
  }
});

document.addEventListener('drop', (event) => {
  dragDepth = 0;
  dropZone.classList.remove('is-dragging');
  if (!event.dataTransfer.types.includes('Files')) {
    return;
  }
  event.preventDefault();
  const file = [...event.dataTransfer.files].find(isImage);
  if (file) {
    readImage(file);
  } else {
    setStatus('That file is not an image. Drop a PNG or JPG.', true);
  }
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = ''; // Allows choosing the same file again.
  if (isImage(file)) {
    readImage(file);
  } else if (file) {
    setStatus('That file is not an image. Choose a PNG or JPG.', true);
  }
});

// Re-read the current image when the language changes.
languageSelect.addEventListener('change', () => {
  saveSetting(SETTINGS.language, languageSelect.value);
  if (currentImage) {
    readImage(currentImage);
  } else if (output.value.trim()) {
    translateNow(); // Text typed or pasted in by hand.
  } else {
    warmUpOcr();
    preloadTranslation();
  }
});

// ---------- Output ----------

output.addEventListener('input', () => {
  updateTextControls();
  clearTimeout(editTimer);
  editTimer = setTimeout(translateNow, EDIT_DELAY_MS);
});

copyButton.addEventListener('click', () => copyText(output, setStatus));

// Clears the image too, or choosing another language would read it again.
clearButton.addEventListener('click', () => {
  currentImage = null;
  previewFrame.hidden = true;
  dropZone.classList.remove('has-image');
  output.value = '';
  setStatus('');
  updateTextControls();
  translateNow();
});

// ---------- Translation output ----------

targetLanguageSelect.addEventListener('change', () => {
  saveSetting(SETTINGS.translateTo, targetLanguageSelect.value);
  if (output.value.trim()) {
    translateNow();
  } else {
    preloadTranslation();
  }
});

translation.addEventListener('input', updateTranslateControls);

copyTranslationButton.addEventListener('click', () => copyText(translation, setTranslateStatus));

async function copyText(box, report) {
  try {
    await navigator.clipboard.writeText(box.value);
    report('Copied to clipboard.');
  } catch {
    box.focus();
    box.select();
    report('Copy was blocked. The text is selected, so press Ctrl+C.', true);
  }
}

// ---------- Start ----------

restoreSettings();
warmUpOcr();
preloadTranslation();

// Shows the paste shortcut a Mac user actually presses.
if (/Mac|iPhone|iPad/.test(navigator.userAgentData?.platform ?? navigator.platform)) {
  document.getElementById('paste-key').textContent = '⌘V';
}
