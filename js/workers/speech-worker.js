// Turns speech into text inside the browser, in a Web Worker so the page stays responsive.
// Transformers.js runs OpenAI's Whisper model locally. The model is served with the page and
// the browser keeps it. The recording itself is never sent anywhere.
import {
  AutoProcessor,
  AutoTokenizer,
  LogitsProcessor,
  LogitsProcessorList,
  WhisperForConditionalGeneration,
  env,
} from '../../vendor/transformers/transformers.min.js';
import { LANGUAGE_CODES } from '../languages.js';
import { SPEECH_MODEL, saveModel, useVendoredModels, useVendoredRuntime } from '../models.js';

useVendoredRuntime(env);
useVendoredModels(env);

const SAMPLE_RATE = 16_000;
const MAX_PART_SECONDS = 30; // Whisper hears at most this much at once.
const MIN_PART_SECONDS = 15;

// Quieter than this all the way through is no speech. Whisper invents words for silence.
const SILENCE_LEVEL = 0.005;

// Fast speech is about 8 tokens a second. The limit stops the model when it gets stuck
// repeating itself.
const MAX_TOKENS_PER_SECOND = 12;

// Whisper starts its answer with the language, the task and "no timestamps". This picks the
// most likely of the allowed languages and fixes the other two.
class AnswerStart extends LogitsProcessor {
  constructor(config, languages) {
    super();
    this.languageTokens = languages.map((language) => config.lang_to_id[`<|${language}|>`]);
    this.fixedTokens = [config.task_to_id.transcribe, config.no_timestamps_token_id];
    this.tokensNotFirst = config.begin_suppress_tokens;
  }

  _call(inputIds, logits) {
    const written = inputIds[0].length; // One token is there from the beginning.
    const scores = logits[0].data;
    if (written === 1) {
      const languageScores = this.languageTokens.map((token) => scores[token]);
      scores.fill(-Infinity);
      this.languageTokens.forEach((token, index) => {
        scores[token] = languageScores[index];
      });
    } else if (written <= 3) {
      scores.fill(-Infinity);
      scores[this.fixedTokens[written - 2]] = 0; // The model itself may rule these out.
    } else if (written === 4) {
      for (const token of this.tokensNotFirst) {
        scores[token] = -Infinity;
      }
    }
    return logits;
  }
}

async function loadSpeechModel() {
  try {
    await saveModel(SPEECH_MODEL, (progress) => postMessage({ type: 'download', ...progress }));
  } catch (error) {
    console.warn('Could not save the speech model, loading it without saving.', error);
  }
  postMessage({ type: 'loading' });
  const [processor, tokenizer, model] = await Promise.all([
    AutoProcessor.from_pretrained(SPEECH_MODEL),
    AutoTokenizer.from_pretrained(SPEECH_MODEL),
    WhisperForConditionalGeneration.from_pretrained(SPEECH_MODEL, { device: 'wasm', dtype: 'q8' }),
  ]);
  return { processor, tokenizer, model };
}

// Cuts a long recording into parts Whisper can hear, at the quietest moment it can find,
// so no word is cut in half.
function splitAudio(audio) {
  const parts = [];
  let start = 0;
  while (audio.length - start > MAX_PART_SECONDS * SAMPLE_RATE) {
    const end = quietestMoment(audio, start + MIN_PART_SECONDS * SAMPLE_RATE, start + MAX_PART_SECONDS * SAMPLE_RATE);
    parts.push(audio.subarray(start, end));
    start = end;
  }
  parts.push(audio.subarray(start));
  return parts;
}

function quietestMoment(audio, from, to) {
  const size = SAMPLE_RATE / 5;
  let quietest = to;
  let lowestLevel = Infinity;
  for (let start = from; start + size <= to; start += size / 2) {
    const level = loudness(audio.subarray(start, start + size));
    if (level < lowestLevel) {
      lowestLevel = level;
      quietest = start + size / 2;
    }
  }
  return quietest;
}

function loudness(samples) {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length);
}

function isSilent(audio) {
  const size = SAMPLE_RATE / 10;
  for (let start = 0; start < audio.length; start += size) {
    if (loudness(audio.subarray(start, start + size)) > SILENCE_LEVEL) {
      return false;
    }
  }
  return true;
}

async function transcribePart({ processor, tokenizer, model }, audio, languages) {
  const { input_features: features } = await processor(audio);
  const config = model.generation_config;
  const processors = new LogitsProcessorList();
  processors.push(new AnswerStart(config, languages));

  const seconds = audio.length / SAMPLE_RATE;
  const answer = await model.generate({
    inputs: features,
    decoder_input_ids: [config.decoder_start_token_id],
    logits_processor: processors,
    max_new_tokens: Math.min(440, Math.ceil(20 + seconds * MAX_TOKENS_PER_SECOND)),
  });
  const tokens = answer.tolist()[0];
  const languageToken = Number(tokens[1]);
  return {
    language: LANGUAGE_CODES.find((language) => config.lang_to_id[`<|${language}|>`] === languageToken),
    text: tokenizer.decode(tokens, { skip_special_tokens: true }).trim(),
  };
}

const speechModel = loadSpeechModel();
speechModel.catch(() => {}); // Reported when there is something to write down.

// The page starts one worker for each dictation and sends one message:
//   { audio, language }  samples at 16 kHz, and the language spoken, or null to detect it
self.addEventListener('message', async ({ data: { audio, language } }) => {
  let phase = 'loading';
  try {
    const loaded = await speechModel;
    phase = 'transcribing';

    const parts = splitAudio(audio);
    const texts = [];
    let heardLanguage = language;
    for (const [index, part] of parts.entries()) {
      postMessage({ type: 'progress', part: index + 1, parts: parts.length });
      if (isSilent(part)) {
        continue;
      }
      const heard = await transcribePart(loaded, part, language ? [language] : LANGUAGE_CODES);
      if (heard.text) {
        texts.push(heard.text);
        heardLanguage = heard.language;
      }
    }
    postMessage({ type: 'result', text: texts.join(' '), language: heardLanguage });
  } catch (error) {
    console.error(error);
    postMessage({ type: 'error', phase });
  }
});
