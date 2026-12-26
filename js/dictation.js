// Dictation: records the microphone and turns the speech into text with speech-worker.js.
import { byId, toMegabytes } from './page.js';

const MAX_RECORDING_SECONDS = 300;
const SPEECH_SAMPLE_RATE = 16_000; // What the speech model expects.
const MODEL_PROBLEM = 'Could not load the speech model. Check your connection.';

const button = byId('dictate-button');
const START_LABEL = button.textContent;

let options = null; // What setUpDictation received.
let isAllowed = true;

// The dictation in progress: { stream, recorder, worker, timer, isWorkerBroken, loadingStatus }.
// Everything that arrives later checks that its own dictation is still this one.
let active = null;

// Shows the button, if this browser can record.
//   getLanguage  returns the language that is spoken, or null to detect it
//   describeLanguage  returns its name for the person, for example "German"
//   setStatus    shows a message
//   onText       receives the words and their language
export function setUpDictation({ getLanguage, describeLanguage, setStatus, onText }) {
  options = { getLanguage, describeLanguage, setStatus, onText };
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return;
  }
  button.hidden = false;
  button.addEventListener('click', () => {
    if (!active) {
      start();
    } else if (active.recorder.state === 'recording') {
      active.recorder.stop();
    } else {
      end('Dictation cancelled.');
    }
  });
}

export function isDictating() {
  return active !== null;
}

// Drops the dictation in progress, for example when an image takes over the text box.
export function cancelDictation() {
  if (active) {
    end('');
  }
}

export function allowDictation(allowed) {
  isAllowed = allowed;
  if (!active) {
    button.disabled = !allowed;
  }
}

// ---------- Recording ----------

async function start() {
  const dictation = { loadingStatus: ['Loading speech model…'] };
  active = dictation;
  button.disabled = true; // Until the microphone is on.

  try {
    dictation.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    if (active !== dictation) {
      stopMicrophone(dictation); // An image arrived while the browser asked for permission.
      return;
    }
    startRecorder(dictation);
  } catch (error) {
    console.error(error);
    if (active === dictation) {
      end(microphoneProblem(error), { isError: true });
    }
    return;
  }

  // The model loads while the person speaks. A new worker each time gives its memory back
  // afterwards, which matters on phones.
  dictation.worker = new Worker(new URL('workers/speech-worker.js', import.meta.url), { type: 'module' });
  dictation.worker.addEventListener('message', ({ data }) => {
    if (active === dictation) {
      onSpeechMessage(dictation, data);
    }
  });
  dictation.worker.addEventListener('error', (event) => {
    console.error(event.message || 'The speech worker failed.');
    dictation.isWorkerBroken = true;
    if (active === dictation && dictation.recorder.state === 'inactive') {
      end(MODEL_PROBLEM, { isError: true });
    }
  });

  showRecordingTime(dictation);
  button.disabled = false;
  button.classList.add('is-recording');
  options.setStatus(`Listening. Speak ${options.describeLanguage()}, then press Stop.`);
}

function startRecorder(dictation) {
  const recording = [];
  const recorder = new MediaRecorder(dictation.stream);
  recorder.addEventListener('dataavailable', ({ data }) => recording.push(data));
  // Also fires when the phone takes the microphone away, for example for a call.
  recorder.addEventListener('stop', () => {
    stopMicrophone(dictation);
    if (active === dictation) {
      transcribe(dictation, new Blob(recording, { type: recorder.mimeType }));
    }
  });
  recorder.start();
  dictation.recorder = recorder;
}

function showRecordingTime(dictation) {
  const startedAt = Date.now();
  const update = () => {
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    button.textContent = `Stop ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (seconds >= MAX_RECORDING_SECONDS) {
      dictation.recorder.stop();
    }
  };
  dictation.timer = setInterval(update, 1000);
  update();
}

function stopMicrophone({ stream, timer }) {
  clearInterval(timer);
  stream?.getTracks().forEach((track) => track.stop());
}

function microphoneProblem(error) {
  if (error.name === 'NotAllowedError') {
    return 'The microphone is blocked. Allow it in the settings of your browser.';
  }
  return error.name === 'NotFoundError' ? 'No microphone found.' : 'Could not use the microphone.';
}

// ---------- Speech to text ----------

async function transcribe(dictation, recording) {
  button.classList.remove('is-recording');
  button.textContent = 'Cancel';
  if (dictation.isWorkerBroken) {
    end(MODEL_PROBLEM, { isError: true });
    return;
  }
  options.setStatus(...dictation.loadingStatus);

  let audio;
  try {
    // Decodes the recording and converts it to the sample rate of the model.
    const decoder = new OfflineAudioContext(1, 1, SPEECH_SAMPLE_RATE);
    audio = (await decoder.decodeAudioData(await recording.arrayBuffer())).getChannelData(0);
  } catch (error) {
    console.error(error);
    if (active === dictation) {
      end('Nothing was recorded. Try again.', { isError: true });
    }
    return;
  }
  if (active === dictation) {
    dictation.worker.postMessage({ audio, language: options.getLanguage() });
  }
}

function onSpeechMessage(dictation, data) {
  switch (data.type) {
    case 'download':
      showLoadingStatus(dictation, 'Loading speech model…', {
        detail: `${toMegabytes(data.loaded)} / ${toMegabytes(data.total)} MB`,
        progress: data.loaded / data.total,
      });
      break;
    case 'loading':
      showLoadingStatus(dictation, 'Writing down your words…');
      break;
    case 'progress':
      options.setStatus('Writing down your words…', { detail: data.parts > 1 ? `${data.part} of ${data.parts}` : '' });
      break;
    case 'result':
      if (data.text) {
        end('Done. Review the text, then copy it.');
        options.onText(data.text, data.language);
      } else {
        end('No speech heard. Try again, closer to the microphone.', { isError: true });
      }
      break;
    case 'error':
      end(data.phase === 'loading' ? MODEL_PROBLEM : 'Could not write down this recording.', { isError: true });
      break;
  }
}

// While recording, the status line keeps saying what to do.
function showLoadingStatus(dictation, ...status) {
  dictation.loadingStatus = status;
  if (dictation.recorder.state === 'inactive') {
    options.setStatus(...status);
  }
}

// Ends the dictation in progress, whatever state it is in, and drops its recording.
function end(...status) {
  const dictation = active;
  active = null;
  stopMicrophone(dictation);
  dictation.worker?.terminate();
  button.classList.remove('is-recording');
  button.textContent = START_LABEL;
  button.disabled = !isAllowed;
  options.setStatus(...status);
}
