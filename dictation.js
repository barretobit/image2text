'use strict';

// Dictation: records the microphone, turns the speech into text with speech-worker.js and
// adds it to the text box. The translation then follows as for any other text.
// Uses the text box, status line and language helpers from app.js.

const dictateButton = document.getElementById('dictate-button');

const DICTATE_LABEL = dictateButton.textContent;
const MAX_RECORDING_SECONDS = 300;
const SPEECH_SAMPLE_RATE = 16_000; // What the speech model expects.

let dictation = null; // The dictation in progress: { stream, recorder, worker, timer, loadingStatus }

async function startDictation() {
  const current = { loadingStatus: 'Loading speech model…' };
  dictation = current;
  dictateButton.disabled = true; // Until the microphone is on.

  try {
    current.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  } catch (error) {
    if (dictation === current) {
      endDictation(microphoneProblem(error), true);
    }
    return;
  }
  if (dictation !== current) {
    stopMicrophone(current); // An image arrived while the browser asked for permission.
    return;
  }

  // The model loads while the user speaks. A new worker each time gives its memory back
  // afterwards, which matters on phones.
  current.worker = new Worker('speech-worker.js', { type: 'module' });
  current.worker.addEventListener('message', ({ data }) => onSpeechMessage(current, data));
  current.worker.addEventListener('error', (event) => {
    console.error(event.message || 'The speech worker failed.');
    current.workerFailed = true;
    if (current.recorder.state === 'inactive') {
      endDictation(SPEECH_MODEL_PROBLEM, true);
    }
  });

  const recording = [];
  current.recorder = new MediaRecorder(current.stream);
  current.recorder.addEventListener('dataavailable', ({ data }) => recording.push(data));
  // Also fires when the phone takes the microphone away, for example for a call.
  current.recorder.addEventListener('stop', () => {
    stopMicrophone(current);
    if (dictation === current) {
      transcribe(current, new Blob(recording, { type: current.recorder.mimeType }));
    }
  });
  current.recorder.start();

  const startedAt = Date.now();
  const showTime = () => {
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    dictateButton.textContent = `Stop ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (seconds >= MAX_RECORDING_SECONDS) {
      current.recorder.stop();
    }
  };
  current.timer = setInterval(showTime, 1000);
  showTime();
  dictateButton.disabled = false;
  dictateButton.classList.add('is-recording');
  const language = isAuto() ? 'English, German, French or Italian' : languageLabel(languageSelect.value);
  setStatus(`Listening. Speak ${language}, then press Stop.`);
}

async function transcribe(current, recording) {
  dictateButton.classList.remove('is-recording');
  dictateButton.textContent = 'Cancel';
  if (current.workerFailed) {
    endDictation(SPEECH_MODEL_PROBLEM, true);
    return;
  }
  setStatus(current.loadingStatus);

  let audio;
  try {
    // Decodes the recording and converts it to the sample rate of the model.
    const decoder = new OfflineAudioContext(1, 1, SPEECH_SAMPLE_RATE);
    audio = (await decoder.decodeAudioData(await recording.arrayBuffer())).getChannelData(0);
  } catch (error) {
    console.error(error);
    if (dictation === current) {
      endDictation('Nothing was recorded. Try again.', true);
    }
    return;
  }
  if (dictation === current) {
    const language = isAuto() ? null : TRANSLATION_LANGUAGES[languageSelect.value];
    current.worker.postMessage({ audio, language });
  }
}

function onSpeechMessage(current, data) {
  if (dictation !== current) {
    return;
  }

  if (data.type === 'download' || data.type === 'loading') {
    current.loadingStatus =
      data.type === 'download'
        ? `Loading speech model… ${toMegabytes(data.loaded)} / ${toMegabytes(data.total)} MB`
        : 'Writing down your words…';
    if (current.recorder.state === 'inactive') {
      setStatus(current.loadingStatus); // While recording, the status says what to do.
    }
  } else if (data.type === 'progress') {
    setStatus(`Writing down your words…${data.parts > 1 ? ` ${data.part} of ${data.parts}` : ''}`);
  } else if (data.type === 'result') {
    if (data.text) {
      addDictatedText(data.text, data.language);
      endDictation('Done. Review the text, then copy it.');
    } else {
      endDictation('No speech heard. Try again, closer to the microphone.', true);
    }
  } else if (data.type === 'error') {
    endDictation(data.phase === 'loading' ? SPEECH_MODEL_PROBLEM : 'Could not write down this recording.', true);
  }
}

function addDictatedText(text, language) {
  const before = output.value;
  output.value = before + (before && !/\s$/.test(before) ? ' ' : '') + text;
  output.scrollTop = output.scrollHeight;
  currentImage = null; // Choosing another language must not read the image again over this text.
  if (isAuto()) {
    rememberDetected(Object.keys(TRANSLATION_LANGUAGES).find((key) => TRANSLATION_LANGUAGES[key] === language));
  }
  updateTextControls();
  translateNow();
}

const SPEECH_MODEL_PROBLEM = 'Could not load the speech model. Check your connection.';

function microphoneProblem(error) {
  if (error.name === 'NotAllowedError') {
    return 'The microphone is blocked. Allow it in the settings of your browser.';
  }
  return error.name === 'NotFoundError' ? 'No microphone found.' : 'Could not use the microphone.';
}

function stopMicrophone({ stream, timer }) {
  clearInterval(timer);
  stream?.getTracks().forEach((track) => track.stop());
}

// Ends the dictation in progress, whatever state it is in, and drops its recording.
function endDictation(message, isError = false) {
  const ended = dictation;
  dictation = null;
  stopMicrophone(ended);
  ended.worker?.terminate();
  dictateButton.classList.remove('is-recording');
  dictateButton.textContent = DICTATE_LABEL;
  dictateButton.disabled = busy;
  setStatus(message, isError);
}

// Called by app.js when an image takes over the text box.
function cancelDictation() {
  if (dictation) {
    endDictation('');
  }
}

dictateButton.addEventListener('click', () => {
  if (!dictation) {
    startDictation();
  } else if (dictation.recorder.state === 'recording') {
    dictation.recorder.stop();
  } else {
    endDictation('Dictation cancelled.');
  }
});

if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
  dictateButton.hidden = false;
}
