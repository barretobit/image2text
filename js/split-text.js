// Cuts a text into pieces the translation models can read, in a way that keeps its layout.

// Opus-MT reads at most 512 tokens at once, so longer text is cut well below that.
const MAX_PIECE_LENGTH = 400;

// OCR keeps the line breaks of the image. Lines this long on average are wrapped
// prose and get joined into sentences; shorter ones (menus, lists, tables) are
// translated line by line, so the layout survives.
const PROSE_LINE_LENGTH = 40;

// Splits the text into blocks (separated by blank lines). Each block holds groups
// that are joined back with its separator; each group holds pieces short enough
// for the model, joined back with spaces.
export function splitText(text, language) {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map((lines) => {
      const averageLength = lines.reduce((sum, line) => sum + line.length, 0) / lines.length;
      if (averageLength < PROSE_LINE_LENGTH) {
        return { separator: '\n', groups: lines.map(cutLongText) };
      }
      return { separator: ' ', groups: splitSentences(lines.join(' '), language).map(cutLongText) };
    });
}

function splitSentences(prose, language) {
  if (typeof Intl.Segmenter !== 'function') {
    return [prose];
  }
  const segmenter = new Intl.Segmenter(language, { granularity: 'sentence' });
  return [...segmenter.segment(prose)].map(({ segment }) => segment.trim()).filter(Boolean);
}

function cutLongText(text) {
  if (text.length <= MAX_PIECE_LENGTH) {
    return [text];
  }
  const pieces = [];
  let piece = '';
  for (const word of text.split(/\s+/).flatMap(cutLongWord)) {
    if (piece && piece.length + 1 + word.length > MAX_PIECE_LENGTH) {
      pieces.push(piece);
      piece = word;
    } else {
      piece = piece ? `${piece} ${word}` : word;
    }
  }
  pieces.push(piece);
  return pieces;
}

// A web address or a key can be longer than a whole piece.
function cutLongWord(word) {
  return word.match(new RegExp(`.{1,${MAX_PIECE_LENGTH}}`, 'gsu')) ?? [];
}
