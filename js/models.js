// The models that run on the device: which files each one has, where they come from, and
// saving them in the browser. The translation and speech workers use this, and so does the
// Offline window. A saved file is never downloaded again.

// The cache Transformers.js itself uses, with the same addresses as keys, so it finds every
// file saved here.
const MODEL_CACHE = 'transformers-cache';

const VENDOR = new URL('../vendor/', import.meta.url).href;

const MODEL_FILES = [
  'config.json',
  'generation_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

export const SPEECH_MODEL = 'whisper-base';

// Size of all files of each model, in bytes. The translation models are Opus-MT, one per direction.
const MODEL_SIZES = {
  [SPEECH_MODEL]: 79_664_191,
  'Xenova/opus-mt-en-de': 111_519_780,
  'Xenova/opus-mt-de-en': 111_519_745,
  'Xenova/opus-mt-en-fr': 113_111_733,
  'Xenova/opus-mt-fr-en': 113_111_733,
  'Xenova/opus-mt-en-it': 136_474_044,
  'Xenova/opus-mt-it-en': 136_865_393,
  'Xenova/opus-mt-de-fr': 115_089_428,
  'Xenova/opus-mt-fr-de': 115_089_430,
  'Xenova/opus-mt-it-fr': 113_057_156,
};

// The models that translate from one language into another. A pair without its own model
// goes through English.
export function modelsFor(from, to) {
  const direct = `Xenova/opus-mt-${from}-${to}`;
  return direct in MODEL_SIZES ? [direct] : [`Xenova/opus-mt-${from}-en`, `Xenova/opus-mt-en-${to}`];
}

export function modelSize(model) {
  return MODEL_SIZES[model];
}

// Points Transformers.js at the ONNX Runtime served with the page. The service worker keeps
// that file, so Transformers.js does not need to keep a second copy.
export function useVendoredRuntime(env) {
  env.backends.onnx.wasm.wasmPaths = {
    mjs: `${VENDOR}onnxruntime/ort-wasm-simd-threaded.mjs`,
    wasm: `${VENDOR}onnxruntime/ort-wasm-simd-threaded.wasm`,
  };
  env.useWasmCache = false;
}

// Lets Transformers.js load the speech model, which is served with the page too.
export function useVendoredModels(env) {
  env.remoteHost = VENDOR;
  env.remotePathTemplate = '{model}/';
}

function modelUrls(model) {
  if (model === SPEECH_MODEL) {
    return [...MODEL_FILES, 'preprocessor_config.json'].map((file) => `${VENDOR}${model}/${file}`);
  }
  return MODEL_FILES.map((file) => `https://huggingface.co/${model}/resolve/main/${file}`);
}

export async function isModelSaved(model) {
  const cache = await caches.open(MODEL_CACHE);
  const saved = await Promise.all(modelUrls(model).map((url) => cache.match(url)));
  return saved.every(Boolean);
}

// Downloads the files of a model that are not saved yet. Files go to the device as they
// arrive, so even a big one needs little memory. Two callers that want the same model
// share one download: the second one waits, then finds everything saved.
export async function saveModel(model, onProgress = () => {}) {
  const save = () => downloadMissingFiles(model, onProgress);
  await (navigator.locks ? navigator.locks.request(`image2text ${model}`, save) : save());
}

async function downloadMissingFiles(model, onProgress) {
  const cache = await caches.open(MODEL_CACHE);
  const total = MODEL_SIZES[model];
  let loaded = 0;
  let reportedPercent = -1;

  const missing = [];
  for (const url of modelUrls(model)) {
    const saved = await cache.match(url);
    if (saved) {
      loaded += Number(saved.headers.get('content-length')) || 0;
    } else {
      missing.push(url);
    }
  }

  for (const url of missing) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`${url} answered ${response.status}.`);
    }
    const counter = new TransformStream({
      transform(chunk, controller) {
        loaded = Math.min(total, loaded + chunk.byteLength);
        const percent = Math.floor((loaded / total) * 100);
        if (percent !== reportedPercent) {
          reportedPercent = percent;
          onProgress({ loaded, total });
        }
        controller.enqueue(chunk);
      },
    });
    // The length of a compressed answer is not the length of the file.
    const headers = new Headers();
    if (!response.headers.has('content-encoding') && response.headers.has('content-length')) {
      headers.set('content-length', response.headers.get('content-length'));
    }
    await cache.put(url, new Response(response.body.pipeThrough(counter), { headers }));
  }
}
