import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitText } from '../js/split-text.js';

const allPieces = (text) => splitText(text, 'en').flatMap(({ groups }) => groups.flat());

test('joins wrapped lines into sentences', () => {
  const [block] = splitText('This is a long sentence that was wrapped by the\nwindow it was shown in. And this is a second one, also long.', 'en');
  assert.equal(block.separator, ' ');
  assert.deepEqual(block.groups, [
    ['This is a long sentence that was wrapped by the window it was shown in.'],
    ['And this is a second one, also long.'],
  ]);
});

test('keeps short lines, such as a menu, apart', () => {
  assert.deepEqual(splitText('Open\nSave as\nClose', 'en'), [{ separator: '\n', groups: [['Open'], ['Save as'], ['Close']] }]);
});

test('makes one block of each paragraph and none of an empty text', () => {
  assert.equal(splitText('One\n\nTwo\n \nThree', 'en').length, 3);
  assert.deepEqual(splitText(' \n\n ', 'en'), []);
});

test('no piece is too long for the model, and nothing gets lost', () => {
  const longSentence = 'word '.repeat(300).trim();
  const longWord = `https://example.com/${'a'.repeat(1500)}`;
  for (const text of [longSentence, longWord]) {
    const pieces = allPieces(text);
    assert.ok(pieces.every((piece) => piece.length > 0 && piece.length <= 400));
    assert.equal(pieces.join('').replaceAll(' ', ''), text.replaceAll(' ', ''));
  }
});
