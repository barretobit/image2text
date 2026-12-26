// Translates text inside the browser, in a Web Worker so the page stays responsive.
// Transformers.js runs Opus-MT models locally. The first use of a language pair
// downloads its model from Hugging Face, and the browser keeps it for next time.
// The text itself is never sent anywhere.
import { env, pipeline } from '../../vendor/transformers/transformers.min.js';
import { modelsFor, saveModel, useVendoredRuntime } from '../models.js';
import { splitText } from '../split-text.js';

useVendoredRuntime(env);

const loadedModels = new Map(); // model id -> translation pipeline
const downloads = new Map(); // model id -> promise of the download that is running

// The page numbers every request. Only the newest one matters: an older translation
// stops between two sentences, and an older request that has not started is skipped.
let latest = { id: 0, models: [], replace: () => {} };
let queue = Promise.resolve();

// Messages from the page:
//   { type: 'prepare', id, from, to }         load the models for a pair, translate nothing
//   { type: 'translate', id, text, from, to } translate the text
//   { type: 'cancel', id }                    drop everything older
// Requests run one after another, because a model cannot run two translations at once.
self.addEventListener('message', ({ data }) => {
  latest.replace();
  const request = { ...data, models: data.type === 'cancel' ? [] : modelsFor(data.from, data.to) };
  request.replaced = new Promise((resolve) => {
    request.replace = resolve;
  });
  latest = request;
  queue = queue.then(() => handle(request));
});

async function handle(request) {
  const { type, id } = request;
  if (type === 'cancel' || request !== latest) {
    return;
  }

  let phase = 'loading';
  try {
    const translators = await loadModels(request);
    if (request !== latest) {
      return;
    }
    postMessage({ type: 'loaded', id });
    if (type === 'prepare') {
      return;
    }
    phase = 'translating';
    const result = await translate(request, translators);
    if (result !== null) {
      postMessage({ type: 'result', id, text: result });
    }
  } catch (error) {
    console.error(error);
    postMessage({ type: 'error', id, phase });
  }
}

// ---------- Models ----------

async function loadModels(request) {
  const { id, models } = request;
  if (models.some((model) => !loadedModels.has(model))) {
    postMessage({ type: 'loading', id });
  }

  // Each model takes a few hundred MB of memory, so drop the ones this pair does not use.
  for (const [model, translator] of loadedModels) {
    if (!models.includes(model)) {
      loadedModels.delete(model);
      await translator.dispose();
    }
  }

  const translators = [];
  for (const model of models) {
    if (!loadedModels.has(model)) {
      // A newer request does not wait for this download, which goes on in the background.
      await Promise.race([download(model), request.replaced]);
      if (request !== latest) {
        return null;
      }
      loadedModels.set(model, await pipeline('translation', model, { device: 'wasm', dtype: 'q8' }));
    }
    translators.push(loadedModels.get(model));
  }
  return translators;
}

// Saves a model on the device. Requests for the same model share one download.
function download(model) {
  if (!downloads.has(model)) {
    const saving = saveModel(model, (progress) => reportDownload(model, progress))
      .catch((error) => console.warn('Could not save the model, loading it without saving.', error))
      .finally(() => downloads.delete(model));
    downloads.set(model, saving);
  }
  return downloads.get(model);
}

function reportDownload(model, progress) {
  const { id, models } = latest;
  if (models.includes(model)) {
    postMessage({ type: 'download', id, model: models.indexOf(model) + 1, models: models.length, ...progress });
  }
}

// ---------- Translation ----------

// Sends the text translated so far after every piece, so the page can show it as it
// grows. Returns null when a newer request replaced this one.
async function translate(request, translators) {
  const { id, text, from } = request;
  const blocks = splitText(text, from);
  const total = blocks.reduce((sum, block) => sum + block.groups.flat().length, 0);
  let done = 0;

  const translatedBlocks = [];
  for (const { separator, groups } of blocks) {
    const translatedGroups = [];
    for (const pieces of groups) {
      const translatedPieces = [];
      for (const piece of pieces) {
        if (request !== latest) {
          return null;
        }
        translatedPieces.push(await translatePiece(piece, translators));
        done += 1;
        const block = [...translatedGroups, translatedPieces.join(' ')].join(separator);
        postMessage({ type: 'partial', id, done, total, text: [...translatedBlocks, block].join('\n\n') });
      }
      translatedGroups.push(translatedPieces.join(' '));
    }
    translatedBlocks.push(translatedGroups.join(separator));
  }
  return translatedBlocks.join('\n\n');
}

async function translatePiece(piece, translators) {
  // Numbers and symbols stay as they are; the models tend to invent words for them.
  if (!/\p{L}/u.test(piece)) {
    return piece;
  }
  let result = piece;
  for (const translator of translators) {
    const [{ translation_text: translated }] = await translator(result);
    result = translated.trim();
  }
  return result;
}
