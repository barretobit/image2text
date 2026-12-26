import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LANGUAGES, LANGUAGE_CODES, detectLanguage } from '../js/languages.js';

test('tells the four languages apart', () => {
  const samples = {
    en: 'Please check the amount and send the payment before Friday.',
    de: 'Bitte überprüfen Sie den Betrag und zahlen Sie bis Freitag.',
    fr: 'Veuillez vérifier le montant et payer avant vendredi, si vous avez reçu la facture.',
    it: "Controllate l'importo della fattura e pagate prima di venerdì.",
  };
  for (const [language, text] of Object.entries(samples)) {
    assert.equal(detectLanguage(text), language, text);
  }
});

test('"du" in German is not taken for French', () => {
  assert.notEqual(detectLanguage('Hast du Zeit? Du kannst kommen'), 'fr');
});

test('does not guess from a text that is too short or has no typical words', () => {
  for (const text of ['', '12:45', 'File Edit View', 'Price per user per month']) {
    assert.equal(detectLanguage(text), null, text);
  }
});

test('no two languages share a word, and Auto translates into another known language', () => {
  const words = LANGUAGE_CODES.flatMap((code) => LANGUAGES[code].words.split(' '));
  assert.equal(new Set(words).size, words.length);
  for (const code of LANGUAGE_CODES) {
    const { autoTarget } = LANGUAGES[code];
    assert.ok(autoTarget in LANGUAGES && autoTarget !== code, code);
  }
});
