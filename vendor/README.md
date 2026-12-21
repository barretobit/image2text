# vendor

The OCR engine and its language data, served with the page, so reading an image depends on no other site. Every file is an unchanged copy from the npm package below, fetched from jsDelivr and checked against jsDelivr's SHA-256.

| Folder            | Package                                      | Files                                                                                                        | Licence    |
| ----------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| `tesseract/`      | `tesseract.js@7.0.0`                         | `dist/tesseract.min.js`, `dist/worker.min.js`                                                                | Apache-2.0 |
| `tesseract-core/` | `tesseract.js-core@7.0.0`                    | `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-relaxedsimd-lstm.wasm.js` | Apache-2.0 |
| `tessdata/`       | `@tesseract.js-data/{eng,deu,fra,ita}@1.0.0` | `4.0.0_best_int/<lang>.traineddata.gz` (from tessdata_best)                                                  | Apache-2.0 |

Each folder holds the licence of its package. `tessdata/LICENSE` comes from the [tessdata_best](https://github.com/tesseract-ocr/tessdata_best) repository, because the data packages do not ship one.

## Which files load

The worker loads one of the three core builds, by what the browser supports (relaxed SIMD, SIMD, or neither). Only the LSTM builds are here, because the app creates its workers with OEM 1 (LSTM only).

## Why translation is not here

Transformers.js and ONNX Runtime stay on jsDelivr. Translation needs Hugging Face for its models anyway, so serving the engine here would add no independence. It would make the first load slower: jsDelivr sends brotli and lets browsers keep files for a year, while GitHub Pages only sends gzip and lets them keep files for 10 minutes. For the ONNX Runtime file alone that is about 4.7 MB from jsDelivr against at least 6.7 MB from GitHub Pages. The models themselves are about 1.1 GB, over the 1 GB limit of a GitHub Pages site.

## Updating

Bump the files together and keep the versions matched: `tesseract.js-core` must be the version `tesseract.js` depends on (`dependencies` in its `package.json`). Then update the version numbers here and in `README.md`.
