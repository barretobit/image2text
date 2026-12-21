# 🔎 IMAGE2TEXT

**Screenshot in, text out**: paste an image, read the text, copy it. All of it happens inside your browser, with a green retro terminal look. 📟

[![Open WebApp](https://img.shields.io/badge/Open_WebApp-Image2Text-brightgreen.svg)](https://barretobit.github.io/image2text/)

[![HTML5](https://img.shields.io/badge/HTML-5-orange.svg)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2020+-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Tesseract.js](https://img.shields.io/badge/Tesseract.js-7.0.0-blue.svg)](https://github.com/naptha/tesseract.js)

I kept running into the same small problem: text stuck inside a screenshot. An error dialog, a slide, a table someone sent as a picture. Retyping it is slow, and uploading it to some online OCR site means handing your image to a stranger. Most of the websites that have this feature require account/login and most likely they have limited usage.
Image2Text fixes that with one static page. It runs [Tesseract.js](https://github.com/naptha/tesseract.js) locally, so there is no backend, no account, no API key and nothing to pay.

💚 **100% free, and it always will be.** No trial, no premium tier, no ads, no "free for the first 10 images". Just open it and use it.

🔒 **Nothing you put in or get out is ever recorded or stored.** Your image and the extracted text live only in the open browser tab. Close or reload the tab and they are gone for good.

## ✨ What it does

- **Paste, drop or pick a file.** Press `Ctrl+V` (`⌘V` on a Mac) right after taking a screenshot, drop an image anywhere on the page, or choose one from disk 🖼️
- **Four languages, detected for you.** English, German, French and Italian. **Auto-detect** recognises the language from the text and, when needed, reads the image again with the right model so accents and umlauts come out right. You can still pick a language yourself 🌍 (if you want another language reach out to me via LinkedIn)
- **Live progress.** A scan line runs over the preview while the text is being read, with a percentage next to it 📈
- **Edit before you copy.** The result lands in a normal text box, so you can fix a typo first, then copy everything with one click 📋
- **Translated as soon as it is read.** The text is translated into English, German, French or Italian on its own, with no button to press, and the translation appears sentence by sentence. The model runs on your own machine, like the OCR, so your text is never sent to a translation service 🔁
- **Private by design.** Your image never leaves your machine 🔒

## 🚀 Getting Started

### Just use it

The app is hosted on GitHub Pages. There is nothing to install:

```
https://barretobit.github.io/image2text/
```

Open it, paste a screenshot, copy the text. That's the whole workflow.

### How to use it

1. Take a screenshot and paste it with `Ctrl+V`, drop an image on the page, or click **Choose file**
2. The language is detected for you (the menu shows it, for example **Auto: German**). If it gets it wrong on a very short text, pick the language yourself and the image is read again
3. Check the extracted text, fix anything the OCR got wrong, and click **Copy**
4. The translation appears next to it by itself. With **Auto**, English text is translated into German, and German, French or Italian text into English. You can pick another language in the **Translation** pane, or **Off**. Edit the text and the translation follows. Click **Copy** to take it

## 🔒 PRIVACY: Nothing Is Recorded, Nothing Is Stored

- ✅ The image is processed **in your browser**. It is never uploaded anywhere
- ✅ **Translation runs in your browser too.** The text is translated on your machine by a downloaded model. It is never sent to a translation service
- ✅ **Nothing you read is saved.** Not your image, not the extracted text, not the translation. No database, no history, no logs. The only things your browser keeps are the OCR language data, the translation models, your two language choices and the last language detected, so the next visit starts faster
- ✅ **No accounts, no cookies, no ads, no tracking of you.** The app has no server of its own
- ✅ **Only an anonymous visit count.** [GoatCounter](https://www.goatcounter.com) counts page views so I know how many people use the app. It sets no cookies, stores no personal data and never sees your image or your text
- ✅ GitHub Pages only serves the static files. It never sees your images or your text

The only network traffic is loading the page itself (which includes the OCR engine and its language data), the VT323 font from Google Fonts, and one page-view ping to GoatCounter. When translation is on, the translation engine also comes from jsDelivr and the translation models from Hugging Face, once per language pair. None of those requests contain your image or your text.

Close the tab and every trace of what you read is gone. **What's yours stays yours.** 🔐

## 💚 Free, Forever

Image2Text is **100% free** and **will always stay free**. There is no paid plan waiting around the corner, no usage limit, no sign up and no ads. It costs nothing to run, because your own browser does all the work, so there is no reason for it to ever cost you anything.

## 🧰 Tech Stack

| Layer         | Technology                                                                         |
| ------------- | ---------------------------------------------------------------------------------- |
| 🏠 Hosting    | GitHub Pages (static, free, HTTPS)                                                 |
| 🎨 Frontend   | HTML5 · CSS3 · Vanilla JavaScript                                                  |
| 🔎 OCR Engine | [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0, served with the page from `vendor/` |
| 🔁 Translation | [Transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 from jsDelivr, running [Opus-MT](https://github.com/Helsinki-NLP/Opus-MT) models from Hugging Face |
| 🔤 Font       | VT323 from Google Fonts                                                            |
| 📊 Analytics  | [GoatCounter](https://www.goatcounter.com) (cookieless page-view count)            |

---

## 📁 Repository Layout

```
image2text/
├── index.html          # the page; loads Tesseract.js from vendor/ and the GoatCounter script
├── style.css           # the retro green terminal theme
├── app.js              # paste, drop and file input, OCR, translation controls, and copy to clipboard
├── translate-worker.js # loads Transformers.js and runs the translation models in a Web Worker
├── llms.txt            # plain summary of the tool for AI assistants and crawlers
├── sitemap.xml         # page list for search engines
└── vendor/             # Tesseract.js, its core and the OCR language data (see vendor/README.md)
```

## 📝 Good to know

- The first read downloads the OCR engine and the language data, a few MB in total, from the same site as the page. Your browser caches them, so the next reads start much faster
- Clean screenshots give the best results. Tiny text, low contrast or complex tables may need a few manual corrections
- The OCR engine and the translation model for your language pair load in the background as soon as the page opens, so a pasted screenshot is read and translated straight away
- The first time, a language pair downloads a model of about 110 to 130 MB. Pairs without their own model (German or French into Italian, Italian into German) go through English, so they download two models and lose a little quality. Your browser keeps the models, so later visits only need a few seconds to load them
- Set the translation to **Off** if you never need it: then no translation model is downloaded at all
- Translation is machine translation. It is good for understanding a text, but check it before you send it to someone

## 🙏 Credits

OCR by [Tesseract.js](https://github.com/naptha/tesseract.js), licensed under Apache-2.0, with language data from [tessdata_best](https://github.com/tesseract-ocr/tessdata_best), licensed under Apache-2.0.
Translation by [Transformers.js](https://github.com/huggingface/transformers.js), licensed under Apache-2.0, with [Opus-MT](https://github.com/Helsinki-NLP/Opus-MT) models by the University of Helsinki, licensed under CC-BY-4.0.

---

Made with 💚 by João Barreto.

- **LinkedIn:** [linkedin.com/in/barretobit](https://linkedin.com/in/barretobit)
- **GitHub:** [github.com/barretobit](https://github.com/barretobit)
