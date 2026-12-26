// The start of the app. It holds the text pane and connects the parts: an image or a
// dictation becomes text here, and every change of the text goes on to the translation.
import { allowDictation, cancelDictation, isDictating, setUpDictation } from './dictation.js';
import { hideImage, listenForImages, showImage, showScanning } from './image-pane.js';
import { offerInstall } from './install.js';
import { LANGUAGES, LANGUAGE_CODES, detectLanguage, languageName } from './languages.js';
import { OcrUnavailableError, prepareOcr, readImage } from './ocr.js';
import { setUpOffline } from './offline.js';
import { byId, copyText, createStatus, percent } from './page.js';
import { loadSetting, saveSetting } from './settings.js';
import { updateTranslation } from './translation.js';

const AUTO = 'auto';

// Wait after the last keystroke before translating edited text again.
const EDIT_DELAY_MS = 800;

const languageSelect = byId('language');
const autoOption = byId('auto-language');
const output = byId('output');
const copyButton = byId('copy-button');
const clearButton = byId('clear-button');
const setStatus = createStatus(byId('status'));

let image = null; // The image on the page.
let reading = null; // AbortController of the read in progress.
let isEdited = false; // The text holds words that are not from the image.
let editTimer = 0;

// ---------- Language ----------

let detectedLanguage = LANGUAGE_CODES[0]; // Auto reads the next image with this language first.

function isAuto() {
  return languageSelect.value === AUTO;
}

// The language the next image is read with first.
function readingLanguage() {
  return isAuto() ? detectedLanguage : languageSelect.value;
}

// The language of the text in the box: as chosen, or in Auto mode as detected from
// the text itself (so hand edits count too), else the last one found.
function textLanguage() {
  if (isAuto()) {
    rememberDetected(detectLanguage(output.value));
  }
  return readingLanguage();
}

// The Auto option shows what it found, for example "Auto: German".
function rememberDetected(language) {
  if (language) {
    detectedLanguage = language;
    saveSetting('detected', language);
    autoOption.textContent = `Auto: ${languageName(language)}`;
  }
}

// Earlier versions saved the names Tesseract uses, for example "deu".
function loadLanguage(setting) {
  const saved = loadSetting(setting);
  return LANGUAGE_CODES.find((code) => code === saved || LANGUAGES[code].ocrCode === saved);
}

// ---------- Image to text ----------

// A new image replaces the one that is being read.
async function takeImage(file) {
  reading?.abort();
  const current = new AbortController();
  reading = current;

  cancelDictation();
  image = file;
  showImage(file);
  setText('');
  isEdited = false;
  setStatus('Starting…');

  try {
    const { text, language } = await readImage(file, {
      language: isAuto() ? null : languageSelect.value,
      guess: detectedLanguage,
      signal: current.signal,
      onProgress: showReadingProgress,
    });
    current.signal.throwIfAborted();
    reading = null;
    if (isAuto() && text) {
      rememberDetected(language);
    }
    setText(text);
    setStatus(text ? 'Done. Review the text, then copy it.' : 'No text found in this image.');
  } catch (error) {
    if (current.signal.aborted) {
      return; // Another image or Clear took over.
    }
    console.error(error);
    reading = null;
    updateControls();
    setStatus(
      error instanceof OcrUnavailableError
        ? 'Could not load the OCR engine. Check your internet connection and try again.'
        : 'Could not read this image. Try a PNG or JPG screenshot.',
      { isError: true },
    );
  }
}

function showReadingProgress({ isReading, progress, detected }) {
  const label = detected ? `${languageName(detected)} detected. Reading again…` : 'Reading text…';
  if (isReading) {
    setStatus(label, { detail: percent(progress), progress });
  } else {
    setStatus(detected ? label : 'Loading OCR engine…');
  }
}

// ---------- The text ----------

// Puts a text in the box and translates it. An empty text gets the translation ready for
// the next one.
function setText(text) {
  output.value = text;
  translateText();
  updateControls();
}

function translateText() {
  clearTimeout(editTimer);
  updateTranslation(output.value, textLanguage());
}

function addDictatedText(text, language) {
  const before = output.value;
  isEdited = true;
  if (isAuto()) {
    rememberDetected(language);
  }
  setText(before + (before && !/\s$/.test(before) ? ' ' : '') + text);
  output.scrollTop = output.scrollHeight;
}

function updateControls() {
  const isReading = reading !== null;
  showScanning(isReading);
  allowDictation(!isReading);
  output.readOnly = isReading; // Or the result would replace what is typed meanwhile.
  copyButton.disabled = output.value === '';
  clearButton.disabled = output.value === '' && image === null;
}

output.addEventListener('input', () => {
  isEdited = true;
  updateControls();
  clearTimeout(editTimer);
  editTimer = setTimeout(translateText, EDIT_DELAY_MS);
});

copyButton.addEventListener('click', () => copyText(output, setStatus));

// Also stops the read in progress, and removes the image, or choosing another language
// would read it again.
clearButton.addEventListener('click', () => {
  reading?.abort();
  reading = null;
  image = null;
  hideImage();
  setText('');
  if (!isDictating()) {
    setStatus('');
  }
});

// Reads the image again in the new language, unless that would throw away someone's words.
languageSelect.addEventListener('change', () => {
  saveSetting('language', languageSelect.value);
  const hasOwnWords = isDictating() || (isEdited && output.value.trim() !== '');
  if (image && !hasOwnWords) {
    takeImage(image);
    return;
  }
  prepareOcr(readingLanguage());
  translateText();
  if (image && !isDictating()) {
    setStatus('Your changes are kept. Add the image again to read it in this language.');
  }
});

// ---------- Start ----------

for (const code of LANGUAGE_CODES) {
  languageSelect.add(new Option(languageName(code), code));
}
languageSelect.value = loadLanguage('language') ?? AUTO;
detectedLanguage = loadLanguage('detected') ?? detectedLanguage;

listenForImages({
  onImage: takeImage,
  onOtherFile: () => setStatus('That file is not an image. Add a PNG or JPG.', { isError: true }),
});
setUpDictation({
  getLanguage: () => (isAuto() ? null : languageSelect.value),
  describeLanguage: () => {
    const names = LANGUAGE_CODES.map(languageName);
    return isAuto() ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : languageName(languageSelect.value);
  },
  setStatus,
  onText: addDictatedText,
});

prepareOcr(readingLanguage());
updateTranslation('', readingLanguage());
offerInstall();
setUpOffline();
