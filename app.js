'use strict';

const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const previewFrame = document.getElementById('preview-frame');
const preview = document.getElementById('preview');
const languageSelect = document.getElementById('language');
const statusText = document.getElementById('status');
const output = document.getElementById('output');
const copyButton = document.getElementById('copy-button');

let worker = null;
let workerLanguage = null;
let currentImage = null;
let busy = false;

// ---------- OCR ----------

// Reuses one Tesseract worker and only recreates it when the language changes.
async function getWorker(language) {
  if (worker && workerLanguage === language) {
    return worker;
  }

  await resetWorker();

  // errorHandler makes sure a failed download rejects instead of hanging.
  worker = await new Promise((resolve, reject) => {
    Tesseract.createWorker(language, 1, {
      logger: showProgress,
      errorHandler: reject,
    }).then(resolve, reject);
  });
  // Without a DPI, Tesseract guesses one from the image and often gets it wrong on screenshots.
  await worker.setParameters({ user_defined_dpi: '300' });
  workerLanguage = language;
  return worker;
}

// Never throws: a worker that already crashed can fail to terminate, and that
// must not hide the real error message from the user.
async function resetWorker() {
  const oldWorker = worker;
  worker = null;
  workerLanguage = null;
  try {
    await oldWorker?.terminate();
  } catch (error) {
    console.warn('Could not stop the old OCR worker.', error);
  }
}

async function readImage(file) {
  if (busy) {
    return; // One image at a time; the select is disabled meanwhile too.
  }

  busy = true;
  currentImage = file;
  output.value = '';
  showPreview(file);
  setBusyState(true);
  setStatus('Starting…');

  try {
    let engine;
    try {
      engine = await getWorker(languageSelect.value);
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
      const { data } = await engine.recognize(image);
      const text = data.text.trim();
      output.value = text;
      setStatus(text ? 'Done. Review the text, then copy it.' : 'No text found in this image.');
    } catch (error) {
      console.error(error);
      await resetWorker();
      setStatus('Could not read this image. Try a PNG or JPG screenshot.', true);
    }
  } finally {
    busy = false;
    setBusyState(false);
  }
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

// ---------- UI helpers ----------

function showProgress({ status, progress }) {
  if (!busy) {
    return;
  }
  if (status === 'recognizing text') {
    setStatus(`Reading text… ${Math.round(progress * 100)}%`);
  } else {
    setStatus('Loading OCR engine…');
  }
}

function showPreview(file) {
  if (preview.src) {
    URL.revokeObjectURL(preview.src);
  }
  preview.src = URL.createObjectURL(file);
  previewFrame.hidden = false;
}

function setBusyState(isBusy) {
  dropZone.classList.toggle('is-scanning', isBusy);
  languageSelect.disabled = isBusy;
  copyButton.disabled = isBusy || output.value.length === 0;
}

function setStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle('is-error', isError);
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

document.addEventListener('drop', (event) => {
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
  if (currentImage) {
    readImage(currentImage);
  }
});

// ---------- Output ----------

output.addEventListener('input', () => {
  copyButton.disabled = busy || output.value.length === 0;
});

copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    setStatus('Copied to clipboard.');
  } catch {
    output.focus();
    output.select();
    setStatus('Copy was blocked. The text is selected, so press Ctrl+C.', true);
  }
});
