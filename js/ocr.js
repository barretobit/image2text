// Reads the text in an image with Tesseract.js, which index.html loads as a global.
import { LANGUAGES, detectLanguage } from './languages.js';
import { prepareImage } from './image-cleanup.js';

// The OCR engine and its language data are served with the page (see vendor/README.md),
// so reading an image depends on no other site.
const VENDOR = new URL('../vendor/', import.meta.url).href;
const OCR_PATHS = {
  workerPath: `${VENDOR}tesseract/worker.min.js`,
  workerBlobURL: false, // Started from its own address, so the service worker can serve it offline.
  corePath: `${VENDOR}tesseract-core/`,
  langPath: `${VENDOR}tessdata`,
};

export class OcrUnavailableError extends Error {}

let current = null; // The engine in use: { language, engine }, where engine is a promise.
let reportProgress = null; // Set while an image is read.

// Loads the engine in the background, so the first paste is read straight away.
export function prepareOcr(language) {
  getEngine(language).catch(() => {}); // Offline now: the next read tries again.
}

// Reads an image. Without a language, it finds the language itself: the first read is good
// enough to tell, even when accents came out wrong. If it is another language than guessed,
// it reads again with that one's model, which gets the accents and umlauts right.
//   guess       the language to try first
//   signal      stops the reading
//   onProgress  receives { isReading, progress, detected }
export async function readImage(file, { language, guess, signal, onProgress }) {
  const firstLanguage = language ?? guess;
  let detected = null;
  reportProgress = (event) => {
    if (!signal.aborted) {
      onProgress({ ...event, detected });
    }
  };

  prepareOcr(firstLanguage); // Loads while the image is cleaned up.
  // Fall back to the original file if the cleanup fails.
  const image = await prepareImage(file).catch((error) => {
    console.warn('Image cleanup failed, reading the original instead.', error);
    return file;
  });

  const text = await recognize(image, firstLanguage, signal);
  detected = language || !text ? null : detectLanguage(text);
  if (!detected || detected === firstLanguage) {
    return { text, language: firstLanguage };
  }

  onProgress({ isReading: true, progress: 0, detected });
  try {
    return { text: await recognize(image, detected, signal), language: detected };
  } catch (error) {
    signal.throwIfAborted();
    console.warn('The second read failed, keeping the first one.', error);
    return { text, language: detected };
  }
}

async function recognize(image, language, signal) {
  signal.throwIfAborted();
  const engine = await getEngine(language).catch((error) => {
    throw new OcrUnavailableError('The OCR engine did not load.', { cause: error });
  });
  signal.throwIfAborted();

  // Tesseract cannot stop halfway, so stopping means dropping the engine.
  let stop;
  const stopped = new Promise((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener('abort', stop);
  });
  try {
    const { data } = await Promise.race([engine.recognize(image), stopped]);
    return data.text.trim();
  } catch (error) {
    current = null; // Stopped or crashed. The next read starts a new engine.
    stopEngine(engine);
    throw error;
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

// Reuses one engine. Another language re-initializes it, which takes a few milliseconds
// once that language's data is cached. Keeps the promise, so a read that starts while the
// engine is still loading waits for that same engine instead of making a second one.
function getEngine(language) {
  if (current?.language === language) {
    return current.engine;
  }
  const entry = { language, engine: loadEngine(language, current?.engine) };
  current = entry;
  entry.engine.catch(() => {
    if (current === entry) {
      current = null;
    }
  });
  return entry.engine;
}

async function loadEngine(language, previous) {
  const { ocrCode } = LANGUAGES[language];
  let engine = await previous?.catch(() => null);
  if (engine) {
    try {
      await engine.reinitialize(ocrCode, 1);
    } catch (error) {
      stopEngine(engine);
      throw error;
    }
  } else {
    // errorHandler makes sure a failed download rejects instead of hanging.
    engine = await new Promise((resolve, reject) => {
      Tesseract.createWorker(ocrCode, 1, { ...OCR_PATHS, logger: onEngineProgress, errorHandler: reject }).then(resolve, reject);
    });
  }
  // Without a DPI, Tesseract guesses one from the image and often gets it wrong on screenshots.
  await engine.setParameters({ user_defined_dpi: '300' });
  return engine;
}

function onEngineProgress({ status, progress }) {
  reportProgress?.({ isReading: status === 'recognizing text', progress });
}

// Never fails: an engine that already crashed can refuse to stop, and that must not hide
// the real error.
function stopEngine(engine) {
  engine.terminate().catch((error) => console.warn('Could not stop the old OCR engine.', error));
}
