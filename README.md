# Image2Text

**Screenshot in, text out**: paste an image, read the text, copy it. All of it happens inside your browser, in a calm, dark interface.

[![Open WebApp](https://img.shields.io/badge/Open_WebApp-Image2Text-brightgreen.svg)](https://barretobit.github.io/image2text/)

[![HTML5](https://img.shields.io/badge/HTML-5-orange.svg)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2022+-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Tesseract.js](https://img.shields.io/badge/Tesseract.js-7.0.0-blue.svg)](https://github.com/naptha/tesseract.js)
[![PWA](https://img.shields.io/badge/PWA-installable-brightgreen.svg)](#-install-it-and-use-it-offline)

I kept running into the same small problem: text stuck inside a screenshot. An error dialog, a slide, a table someone sent as a picture. Retyping it is slow, and uploading it to some online OCR site means handing your image to a stranger. Most of the websites that have this feature require account/login and most likely they have limited usage.
Image2Text fixes that with one static page. It runs [Tesseract.js](https://github.com/naptha/tesseract.js) locally, so there is no backend, no account, no API key and nothing to pay.

💚 **100% free, and it always will be.** No trial, no premium tier, no ads, no "free for the first 10 images". Just open it and use it.

🔒 **Nothing you put in or get out is ever recorded or stored.** Your image and the extracted text live only in the open browser tab. Close or reload the tab and they are gone for good.

## ✨ What it does

- **Paste, drop or pick a file.** Press `Ctrl+V` (`⌘V` on a Mac) right after taking a screenshot, drop an image anywhere on the page, or choose one from disk 🖼️
- **Four languages, detected for you.** English, German, French and Italian. **Auto-detect** recognises the language from the text and, when needed, reads the image again with the right model so accents and umlauts come out right. You can still pick a language yourself 🌍 (if you want another language reach out to me via LinkedIn)
- **Live progress.** A scan line runs over the preview while the text is being read, and the **Text** pane shows the percentage. Translations and model downloads show their progress too 📈
- **Edit before you copy.** The result lands in a normal text box, so you can fix a typo first, then copy everything with one click. You can also type or paste your own text there to translate it 📋
- **Translated as soon as it is read.** The text is translated into English, German, French or Italian on its own, with no button to press, and the translation appears sentence by sentence. The model runs on your own machine, like the OCR, so your text is never sent to a translation service 🔁
- **Dictate instead of typing.** Press **Dictate**, speak English, German, French or Italian, and press **Stop**. Your words land in the text box and are translated, so you can speak English and copy German. The speech model runs on your own device 🎙️
- **Install it, use it offline.** Add it to the Home Screen of an Android phone, an iPhone or an iPad. Once its parts are saved, it needs no connection at all 📱
- **Private by design.** Your image and your voice never leave your machine 🔒

## 🚀 Getting Started

### Just use it

The app is hosted on GitHub Pages. You don't have to install anything:

```
https://barretobit.github.io/image2text/
```

Open it, paste a screenshot, copy the text. That's the whole workflow.

### How to use it

1. Take a screenshot and paste it with `Ctrl+V`, drop an image on the page, or click the image pane to choose a file (**Choose another** once an image is there). A new image replaces the one being read
2. The language is detected for you (the menu shows it, for example **Auto: German**). If it gets it wrong on a very short text, pick the language yourself and the image is read again. Text you have edited or dictated is kept: add the image again to read it in the new language
3. Check the extracted text, fix anything the OCR got wrong, and click **Copy**
4. The translation appears next to it by itself. With **Auto**, English text is translated into German, and German, French or Italian text into English. You can pick another language in the **Translation** pane, or **Off**. Edit the text and the translation follows. Click **Copy** to take it
5. To dictate, click **Dictate**, allow the microphone, speak, and click **Stop**. A recording can be up to 5 minutes long. New dictation is added after the text that is already there. **Clear** empties the box, removes the image and stops a read in progress

### 📱 Install it and use it offline

- **Android:** open the app in Chrome and tap **Install app**
- **iPhone and iPad:** open the app in Safari, tap **Share**, then **Add to Home Screen**. Then open it once from the Home Screen while you are online: iOS keeps the files of an installed app apart from Safari, so they are downloaded once more
- **Computer:** nothing to install. The app works offline in the browser too, once its parts are saved. If you want it in its own window, use the install option in the menu of your browser

The **Offline** button shows what is saved on your device:

| Part                                    | Download                    | Saved                                                                |
| --------------------------------------- | --------------------------- | -------------------------------------------------------------------- |
| App and text recognition, all languages | about 12 MB                 | by itself, on the first visit                                        |
| Dictation, all languages                | 80 MB                       | by itself in the installed app, otherwise with the first dictation   |
| Translation                             | 110 to 140 MB per direction | by itself for the languages you use, or with **Save** for the others |

A saved part is never downloaded again. On later visits the app only asks the server whether its own small files have changed.

## 🔒 PRIVACY: Nothing Is Recorded, Nothing Is Stored

- ✅ The image is processed **in your browser**. It is never uploaded anywhere
- ✅ **Translation runs in your browser too.** The text is translated on your machine by a downloaded model. It is never sent to a translation service
- ✅ **Dictation runs in your browser as well.** Your recording is turned into text on your device and then dropped. It does not use the speech service of Google or Apple
- ✅ **Nothing you read or say is saved.** Not your image, not your recording, not the text, not the translation. No database, no history, no logs. The only things your browser keeps are the app itself, the OCR language data, the speech and translation models, your two language choices, the last language detected and whether you closed the install tip
- ✅ **No accounts, no cookies, no ads, no tracking of you.** The app has no server of its own
- ✅ **Only an anonymous visit count.** [GoatCounter](https://www.goatcounter.com) counts page views so I know how many people use the app. It sets no cookies, stores no personal data and never sees your image, your voice or your text
- ✅ GitHub Pages only serves the static files. It never sees your images, your voice or your text

The only network traffic is loading the page itself (which includes the OCR engine, its language data and the speech model), and one page-view ping to GoatCounter. When translation is on, the translation models come from Hugging Face, once per model. None of those requests contain your image, your voice or your text.

Close the tab and every trace of what you read is gone. **What's yours stays yours.** 🔐

## 💚 Free, Forever

Image2Text is **100% free** and **will always stay free**. There is no paid plan waiting around the corner, no usage limit, no sign up and no ads. It costs nothing to run, because your own browser does all the work, so there is no reason for it to ever cost you anything.

## 🧰 Tech Stack

| Layer          | Technology                                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🏠 Hosting     | GitHub Pages (static, free, HTTPS)                                                                                                                                                  |
| 🎨 Frontend    | HTML5 · CSS3 · Vanilla JavaScript                                                                                                                                                   |
| 🔎 OCR Engine  | [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0, served with the page from `vendor/`                                                                                   |
| 🔁 Translation | [Transformers.js](https://github.com/huggingface/transformers.js) 4.3.2, served from `vendor/`, running [Opus-MT](https://github.com/Helsinki-NLP/Opus-MT) models from Hugging Face |
| 🎙️ Dictation   | Transformers.js running [Whisper base](https://github.com/openai/whisper), served from `vendor/`                                                                                    |
| 📱 Offline     | Web app manifest and a service worker                                                                                                                                               |
| 📊 Analytics   | [GoatCounter](https://www.goatcounter.com) (cookieless page-view count)                                                                                                             |

---

## 📁 Repository Layout

```
image2text/
├── index.html              # the page
├── style.css               # the dark look; colors and sizes are variables at the top
├── js/
│   ├── main.js             # start: holds the text pane and connects the parts below
│   ├── languages.js        # the one list of languages, and detecting the language of a text
│   ├── image-pane.js       # paste, drop, file picker and the preview
│   ├── image-cleanup.js    # makes an image easier to read: size, gray, dark text on light
│   ├── ocr.js              # reads an image with Tesseract.js
│   ├── translation.js      # the translation pane
│   ├── split-text.js       # cuts a text into pieces the translation models can read
│   ├── dictation.js        # records the microphone and gets the words
│   ├── models.js           # the list of models, and downloading each one only once
│   ├── offline.js          # the Offline window, and registering the service worker
│   ├── install.js          # offers to install the app on phones
│   ├── page.js             # small helpers: status line, copy
│   ├── device.js           # what kind of device this is
│   ├── settings.js         # the choices the browser remembers
│   └── workers/            # Web Workers that run the translation and speech models
├── sw.js                   # service worker: opens the app offline, keeps vendor/ on the device
├── manifest.json           # name, icons and colors of the installed app
├── icons/                  # icon.svg is the source of the PNG files
├── tests/                  # run with: node --test
├── server.js               # local preview server, not used by GitHub Pages
├── llms.txt                # plain summary of the tool for AI assistants and crawlers
├── sitemap.xml             # page list for search engines
└── vendor/                 # OCR engine, speech model and Transformers.js (see vendor/README.md)
```

An image or a dictation becomes text in `main.js`, and every change of the text goes on to `translation.js`. The image, dictation and translation parts do not know each other.

## 📝 Good to know

- The first visit downloads the OCR engine, the language data and the engine that runs the models, about 12 MB in total, from the same site as the page. Your browser keeps them
- Translation is on by default, so the first visit also starts downloading a translation model of about 110 MB in the background, before you add an image. Keep that in mind on mobile data
- Dictation works best with clear speech and little noise. Check names and unusual words. How long the writing takes depends on the device. In Chrome, Edge and Firefox it is up to three times as fast from the second visit on, because the service worker then lets it use several processor cores
- Browsers can delete saved files when a device runs out of space, and Safari also does it when a website was not used for 7 days of browsing. The installed app on the iPhone is safe from the 7-day rule
- Clean screenshots give the best results, in light or dark mode. Handwriting, tiny text, low contrast or complex tables may need manual corrections
- It reads images only, not PDF files
- The OCR engine and the translation model for your language pair load in the background as soon as the page opens, so a pasted screenshot is read and translated straight away
- Each direction, for example German into English, has its own model of about 110 to 140 MB, downloaded the first time you need it. Pairs without their own model (German or French into Italian, Italian into German) go through English, so they download two models and lose a little quality. Your browser keeps the models, so later visits only need a few seconds to load them
- Set the translation to **Off** if you never need it: that stops a download in progress, and no other translation model is downloaded
- Translation is machine translation. It is good for understanding a text, but check it before you send it to someone

## 🙏 Credits

OCR by [Tesseract.js](https://github.com/naptha/tesseract.js), licensed under Apache-2.0, with language data from [tessdata_best](https://github.com/tesseract-ocr/tessdata_best), licensed under Apache-2.0.
Dictation by [Whisper](https://github.com/openai/whisper) from OpenAI, licensed under MIT, in the [ONNX version](https://huggingface.co/onnx-community/whisper-base) by the ONNX community, licensed under Apache-2.0.
Translation by [Transformers.js](https://github.com/huggingface/transformers.js), licensed under Apache-2.0, with [Opus-MT](https://github.com/Helsinki-NLP/Opus-MT) models by the University of Helsinki, licensed under CC-BY-4.0.

---

Made with 💚 by João Barreto.

- **LinkedIn:** [linkedin.com/in/barretobit](https://linkedin.com/in/barretobit)
- **GitHub:** [github.com/barretobit](https://github.com/barretobit)
