# 🔎 IMAGE2TEXT

**Screenshot in, text out**: paste an image, read the text, copy it. All of it happens inside your browser, with a green retro terminal look. 📟

[![Open WebApp](https://img.shields.io/badge/Open_WebApp-Image2Text-brightgreen.svg)](https://barretobit.github.io/image2text/)

[![HTML5](https://img.shields.io/badge/HTML-5-orange.svg)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2020+-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Tesseract.js](https://img.shields.io/badge/Tesseract.js-7.0.0-blue.svg)](https://github.com/naptha/tesseract.js)

I kept running into the same small problem: text stuck inside a screenshot. An error dialog, a slide, a table someone sent as a picture. Retyping it is slow, and uploading it to some online OCR site means handing your image to a stranger. Image2Text fixes that with one static page. It runs [Tesseract.js](https://github.com/naptha/tesseract.js) locally, so there is no backend, no account, no API key and nothing to pay.

> 💚 **100% free, and it always will be.** No trial, no premium tier, no ads, no "free for the first 10 images". Just open it and use it.
>
> 🔒 **Nothing you put in or get out is ever recorded or stored.** Your image and the extracted text live only in the open browser tab. Close or reload the tab and they are gone for good.

---

## ✨ What it does

- **Paste, drop or pick a file.** Press `Ctrl+V` (`⌘V` on a Mac) right after taking a screenshot, drop an image anywhere on the page, or choose one from disk 🖼️
- **Four languages.** English, German, French and Italian. Switch the language and the current image is read again straight away 🌍
- **Live progress.** A scan line runs over the preview while the text is being read, with a percentage next to it 📈
- **Edit before you copy.** The result lands in a normal text box, so you can fix a typo first, then copy everything with one click 📋
- **Private by design.** Your image never leaves your machine 🔒

---

## 🚀 Getting Started

### Just use it

The app is hosted on GitHub Pages. There is nothing to install:

```
https://barretobit.github.io/image2text/
```

Open it, paste a screenshot, copy the text. That's the whole workflow.

### How to use it

1. Take a screenshot and paste it with `Ctrl+V`, drop an image on the page, or click **choose a file**
2. If the text is not in English, pick the right language. The image is read again automatically
3. Check the extracted text, fix anything the OCR got wrong, and click **Copy text**

---

## 🔒 PRIVACY: Nothing Is Recorded, Nothing Is Stored

- ✅ The image is processed **in your browser**. It is never uploaded anywhere
- ✅ **Nothing you read is saved.** Not your image, not the extracted text. No database, no history, no logs. The only thing your browser keeps is the OCR engine's language data, so the next start is faster
- ✅ **No accounts, no tracking, no analytics, no cookies.** The app has no server of its own
- ✅ GitHub Pages only serves the static files. It never sees your images or your text

The only network traffic is loading the page itself, the VT323 font from Google Fonts, and the OCR engine plus language data from jsDelivr. None of those requests contain your image or your text.

Close the tab and every trace of what you read is gone. **What's yours stays yours.** 🔐

---

## 💚 Free, Forever

Image2Text is **100% free** and **will always stay free**. There is no paid plan waiting around the corner, no usage limit, no sign up and no ads. It costs nothing to run, because your own browser does all the work, so there is no reason for it to ever cost you anything.

---

## 🧰 Tech Stack

| Layer          | Technology                                             |
| -------------- | ------------------------------------------------------ |
| 🏠 Hosting     | GitHub Pages (static, free, HTTPS)                     |
| 🎨 Frontend    | HTML5 · CSS3 · Vanilla JavaScript                      |
| 🔎 OCR Engine  | [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0, loaded from jsDelivr |
| 🔤 Font        | VT323 from Google Fonts                                |

---

## 📁 Repository Layout

```
image2text/
├── index.html  # the page; loads Tesseract.js from jsDelivr
├── style.css   # the retro green terminal theme
└── app.js      # paste, drop and file input, OCR, and copy to clipboard
```

### 💻 Running it locally

Serve the folder with any static web server instead of opening `index.html` straight from disk:

- **VS Code:** install the **Live Server** extension, right click `index.html` and pick **Open with Live Server**
- **Terminal:** run `python -m http.server 8000` (or `npx serve .`) and open [http://localhost:8000](http://localhost:8000)

### 🌐 Deploying your own copy

1. Fork or push this repository to a **public** GitHub repository (Pages on private repositories needs a paid plan)
2. Go to **Settings → Pages**, set **Source** to **Deploy from a branch**, choose **main** and **/ (root)**, and save
3. A minute or two later, your copy is live at `https://<your-username>.github.io/image2text/`

---

## 📝 Good to know

- The first read downloads the OCR engine and the language data, a few MB in total. Your browser caches them, so the next reads start much faster
- Clean screenshots give the best results. Tiny text, low contrast or complex tables may need a few manual corrections
- Tesseract.js is pinned to **7.0.0** in `index.html`. To upgrade, change the version in that script URL

---

## 🙏 Credits

OCR by [Tesseract.js](https://github.com/naptha/tesseract.js), licensed under Apache-2.0.

---

Made with 💚 by João Barreto.

- **LinkedIn:** [linkedin.com/in/barretobit](https://linkedin.com/in/barretobit)
- **GitHub:** [github.com/barretobit](https://github.com/barretobit)
