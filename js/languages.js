// The languages of the app. This table is the only place that lists them: the menus, text
// recognition, dictation, translation and the Offline window all read it.
//
// Adding one also takes its data in vendor/tessdata/ (and in PACKAGES in sw.js) and its
// translation models in models.js.
//
//   name        as shown in the menus
//   ocrCode     the name Tesseract uses for it
//   autoTarget  what the Auto translation turns it into
//   words       short, frequent words that belong to this language only. Words that two of
//               the languages share are left out on purpose (la, il, des, was, an, on, si,
//               da, ma, come, du, will, plus, per)
//   letters     letters that only this language uses
export const LANGUAGES = {
  en: {
    name: 'English',
    ocrCode: 'eng',
    autoTarget: 'de',
    words: 'the and of to is are be been this that with for you your not have has can from it at by or which we they there would should please',
    letters: null,
  },
  de: {
    name: 'German',
    ocrCode: 'deu',
    autoTarget: 'en',
    words: 'der die das und ist nicht ein eine einen dem den mit sich auf für von zu im sie wir ich es auch wird werden oder bitte kann können wurde sind bei aus nach über noch wenn',
    letters: /[äöüß]/g,
  },
  fr: {
    name: 'French',
    ocrCode: 'fra',
    autoTarget: 'en',
    words: 'le les et est une un pour pas que qui dans sur avec ne au aux ce cette vous nous sont être été par mais ou votre vos elle',
    letters: /[êâçœîûë]/g,
  },
  it: {
    name: 'Italian',
    ocrCode: 'ita',
    autoTarget: 'en',
    words: 'lo gli della delle dei degli che non con una uno sono è e del al alla nel nella questo questa anche più sul sulla essere stato può tutti ci di',
    letters: /[òì]/g,
  },
};

export const LANGUAGE_CODES = Object.keys(LANGUAGES);

const WORD_SETS = Object.fromEntries(LANGUAGE_CODES.map((code) => [code, new Set(LANGUAGES[code].words.split(' '))]));

export function languageName(code) {
  return LANGUAGES[code].name;
}

// Counts words and letters typical of each language. Returns null when the text is too
// short or too mixed to tell, for example a few menu labels.
export function detectLanguage(text) {
  const lower = text.toLowerCase();
  const words = lower.match(/\p{L}+/gu) ?? [];

  const scores = LANGUAGE_CODES.map((code) => {
    const { letters } = LANGUAGES[code];
    const typicalWords = words.filter((word) => WORD_SETS[code].has(word)).length;
    const typicalLetters = letters ? (lower.match(letters) ?? []).length : 0;
    return { code, score: typicalWords + typicalLetters };
  });

  const [best, second] = scores.sort((a, b) => b.score - a.score);
  return best.score >= 2 && best.score >= second.score * 1.5 ? best.code : null;
}
