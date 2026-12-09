// Translates text inside the browser, in a Web Worker so the page stays responsive.
// Transformers.js runs Opus-MT models locally. The first use of a language pair
// downloads its model from Hugging Face, and the browser keeps it for next time.
// The text itself is never sent anywhere.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

// Pairs that have their own Opus-MT model. Every other pair goes through English.
const DIRECT_PAIRS = new Set(['en-de', 'de-en', 'en-fr', 'fr-en', 'en-it', 'it-en', 'de-fr', 'fr-de', 'it-fr']);

// Opus-MT reads at most 512 tokens at once, so longer text is cut well below that.
const MAX_PIECE_LENGTH = 400;

// OCR keeps the line breaks of the image. Lines this long on average are wrapped
// prose and get joined into sentences; shorter ones (menus, lists, tables) are
// translated line by line, so the layout survives.
const PROSE_LINE_LENGTH = 40;

const loadedModels = new Map(); // model id -> translation pipeline

// The page numbers every request. Only the newest one matters: an older translation
// stops between two sentences, and an older request that has not started is skipped.
let latestRequest = 0;
let queue = Promise.resolve();

function modelsFor(from, to) {
  const steps = DIRECT_PAIRS.has(`${from}-${to}`) ? [[from, to]] : [[from, 'en'], ['en', to]];
  return steps.map(([source, target]) => `Xenova/opus-mt-${source}-${target}`);
}

async function loadModels(models) {
  if (models.some((model) => !loadedModels.has(model))) {
    postMessage({ type: 'loading' });
  }

  // Each model takes a few hundred MB of memory, so drop the ones this pair does not use.
  for (const [model, translator] of loadedModels) {
    if (!models.includes(model)) {
      loadedModels.delete(model);
      await translator.dispose();
    }
  }

  const translators = [];
  for (const [index, model] of models.entries()) {
    if (!loadedModels.has(model)) {
      const translator = await pipeline('translation', model, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: (info) => {
          if (info.status === 'progress_total') {
            postMessage({
              type: 'download',
              model: index + 1,
              models: models.length,
              loaded: info.loaded,
              total: info.total,
            });
          }
        },
      });
      loadedModels.set(model, translator);
    }
    translators.push(loadedModels.get(model));
  }
  return translators;
}

// Splits the text into blocks (separated by blank lines). Each block holds groups
// that are joined back with its separator; each group holds pieces short enough
// for the model, joined back with spaces.
function splitText(text, language) {
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(language, { granularity: 'sentence' }) : null;

  return text
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map((lines) => {
      const averageLength = lines.reduce((sum, line) => sum + line.length, 0) / lines.length;
      if (averageLength < PROSE_LINE_LENGTH) {
        return { separator: '\n', groups: lines.map(cutLongText) };
      }
      const prose = lines.join(' ');
      const sentences = segmenter
        ? [...segmenter.segment(prose)].map(({ segment }) => segment.trim()).filter(Boolean)
        : [prose];
      return { separator: ' ', groups: sentences.map(cutLongText) };
    });
}

function cutLongText(text) {
  if (text.length <= MAX_PIECE_LENGTH) {
    return [text];
  }
  const pieces = [];
  let piece = '';
  for (const word of text.split(/\s+/)) {
    if (piece && piece.length + 1 + word.length > MAX_PIECE_LENGTH) {
      pieces.push(piece);
      piece = word;
    } else {
      piece = piece ? `${piece} ${word}` : word;
    }
  }
  if (piece) {
    pieces.push(piece);
  }
  return pieces;
}

// Sends the text translated so far after every piece, so the page can show it as it
// grows. Returns null when a newer request replaced this one.
async function translate(id, text, language, translators) {
  const blocks = splitText(text, language);
  const total = blocks.reduce((sum, block) => sum + block.groups.flat().length, 0);
  let done = 0;

  const translatedBlocks = [];
  for (const { separator, groups } of blocks) {
    const translatedGroups = [];
    for (const pieces of groups) {
      const translatedPieces = [];
      for (const piece of pieces) {
        if (id !== latestRequest) {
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

// Messages from the page:
//   { type: 'preload', id, from, to }        load the models for a pair, translate nothing
//   { type: 'translate', id, text, from, to } translate the text
//   { type: 'cancel', id }                    drop everything older
// Requests run one after another, because a model cannot run two translations at once.
self.addEventListener('message', ({ data }) => {
  latestRequest = data.id;
  queue = queue.then(() => handle(data));
});

async function handle({ type, id, text, from, to }) {
  if (type === 'cancel' || id !== latestRequest) {
    return;
  }

  let phase = 'loading';
  try {
    const translators = await loadModels(modelsFor(from, to));
    postMessage({ type: 'loaded', id, from, to });
    if (type === 'preload') {
      return;
    }
    phase = 'translating';
    const result = await translate(id, text, from, translators);
    if (result !== null) {
      postMessage({ type: 'result', id, text: result });
    }
  } catch (error) {
    console.error(error);
    postMessage({ type: 'error', id, phase, message: String(error?.message ?? error) });
  }
}
