# vendor

The packages the app is built on, served with the page, so reading an image and dictating depend on no other site, and the app can work offline. Every file is an unchanged copy. The npm packages were fetched from jsDelivr and the speech model from Hugging Face, and checked against the SHA-256 published there.

| Folder            | Package                                      | Files                                                                                                        | Licence    |
| ----------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| `tesseract/`      | `tesseract.js@7.0.0`                         | `dist/tesseract.min.js`, `dist/worker.min.js`                                                                | Apache-2.0 |
| `tesseract-core/` | `tesseract.js-core@7.0.0`                    | `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-relaxedsimd-lstm.wasm.js` | Apache-2.0 |
| `tessdata/`       | `@tesseract.js-data/{eng,deu,fra,ita}@1.0.0` | `4.0.0_best_int/<lang>.traineddata.gz` (from tessdata_best)                                                  | Apache-2.0 |
| `transformers/`   | `@huggingface/transformers@4.3.2`            | `dist/transformers.min.js`                                                                                   | Apache-2.0 |
| `onnxruntime/`    | `onnxruntime-web@1.31.0-dev.20260914-8d85527a0` | `dist/ort-wasm-simd-threaded.mjs`, `dist/ort-wasm-simd-threaded.wasm`                                     | MIT        |
| `whisper-base/`   | [`onnx-community/whisper-base`](https://huggingface.co/onnx-community/whisper-base) at revision `27a07b4` | the 8-bit model (`onnx/*_quantized.onnx`), its tokenizer and settings | Apache-2.0, original model MIT |
| `vt323/`          | VT323 v18 from Google Fonts                  | the Latin subset, `vt323.woff2`                                                                              | OFL-1.1    |

Each folder holds the licence of its package. `tessdata/LICENSE` comes from the [tessdata_best](https://github.com/tesseract-ocr/tessdata_best) repository, because the data packages do not ship one.

## Which files load

The Tesseract worker loads one of the three core builds, by what the browser supports (relaxed SIMD, SIMD, or neither). Only the LSTM builds are here, because the app creates its workers with OEM 1 (LSTM only).

ONNX Runtime runs the speech and translation models. This is its smallest build, for the processor only. Transformers.js would load a build with graphics card support from jsDelivr, almost twice the size, which the app does not use.

The service worker (`sw.js`) downloads these files once and then answers from the device. The speech model is the exception: `models.js` saves it, together with the translation models.

## Why Whisper base

- `whisper-tiny` is half the size, but in a small test (three real recordings) it got about half the German words wrong, and base about a fifth.
- `whisper-small` is better, but its decoder has 157 MB. GitHub refuses files over 100 MB, and it is slow on a phone.

GitHub shows a warning for files over 50 MB, so also for the 54 MB decoder here. The push still works.

## Why the translation models are not here

They are about 1.1 GB together, over the 1 GB limit of a GitHub Pages site. They come from Hugging Face, once, and `models.js` keeps them on the device.

## Updating

Bump the files together and keep the versions matched: `tesseract.js-core` must be the version `tesseract.js` depends on (`dependencies` in its `package.json`). The same goes for ONNX Runtime and `@huggingface/transformers`. Then update the version numbers here, in `README.md` and in `PACKAGES` in `sw.js`: devices only download a package again when its version there changes.

The speech model is saved by its address, so a new one needs a new folder name (`SPEECH_MODEL` in `models.js`).
