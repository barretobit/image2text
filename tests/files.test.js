// The service worker lists every file by hand. A file that is missing there breaks the app
// offline, and nothing else would show it.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { LANGUAGES, LANGUAGE_CODES } from '../js/languages.js';
import { SPEECH_MODEL, modelSize, modelsFor } from '../js/models.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const exists = (path) => existsSync(new URL(path, root));
const filesIn = (folder) => readdirSync(new URL(folder, root), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());

const worker = read('sw.js');
const appFiles = worker
  .match(/APP_FILES = \[(.*?)\];/s)[1]
  .match(/'[^']+'/g)
  .map((text) => text.slice(1, -1));

test('the service worker keeps every script and icon, and only files that exist', () => {
  for (const folder of ['js', 'icons']) {
    const listed = appFiles.filter((path) => path.startsWith(`${folder}/`)).map((path) => path.split('/').at(-1));
    assert.deepEqual(listed.sort(), filesIn(folder).map(({ name }) => name).sort());
  }
  for (const path of appFiles) {
    assert.ok(exists(path), path);
  }
});

test('every package file of the service worker exists', () => {
  const packages = [...worker.matchAll(/folder: '([^']+)',\s*version: '[^']+',\s*files: \[(.*?)\]/gs)];
  assert.equal(packages.length, 5);
  for (const [, folder, files] of packages) {
    for (const [, file] of files.matchAll(/'([^']+)'/g)) {
      assert.ok(exists(`vendor/${folder}/${file}`), `${folder}/${file}`);
    }
  }
});

test('the page and the manifest point to files that exist', () => {
  const inPage = [...read('index.html').matchAll(/(?:src|href)="(?!https?:)([^"]+)"/g)].map(([, path]) => path);
  const inManifest = JSON.parse(read('manifest.json')).icons.map(({ src }) => src);
  for (const path of [...inPage, ...inManifest]) {
    assert.ok(exists(path), path);
  }
});

test('every language has its data, and every pair its models', () => {
  assert.ok(modelSize(SPEECH_MODEL) > 0);
  for (const from of LANGUAGE_CODES) {
    const data = `${LANGUAGES[from].ocrCode}.traineddata.gz`;
    assert.ok(exists(`vendor/tessdata/${data}`) && worker.includes(data), data);
    for (const to of LANGUAGE_CODES.filter((code) => code !== from)) {
      assert.ok(modelsFor(from, to).every(modelSize), `${from} to ${to}`);
    }
  }
});
