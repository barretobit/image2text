// Prepares an image for text recognition. Tesseract reads best when letters are at least
// ~20 px tall, the text is dark on a light background, and nothing touches the image edge.
// Screenshots often break all three, so every image is fixed up before reading.

const MAX_CANVAS_PIXELS = 16_000_000; // iOS Safari draws nothing on a canvas over 16.7 million.
const BORDER_SIZE = 10;

export async function prepareImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = scaleFor(bitmap.width, bitmap.height);
  const width = Math.max(1, Math.floor(bitmap.width * scale));
  const height = Math.max(1, Math.floor(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width + BORDER_SIZE * 2;
  canvas.height = height + BORDER_SIZE * 2;
  const context = canvas.getContext('2d', { willReadFrequently: true });

  // White first: it becomes the border, and transparent parts of a PNG read as background.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, BORDER_SIZE, BORDER_SIZE, width, height);
  bitmap.close();

  const pixels = context.getImageData(BORDER_SIZE, BORDER_SIZE, width, height);
  makeDarkTextOnLight(pixels.data);
  context.putImageData(pixels, BORDER_SIZE, BORDER_SIZE);
  return canvas;
}

// Doubles a normal screenshot, keeps a photo as it is and shrinks one that is too big.
export function scaleFor(width, height) {
  const pixels = width * height;
  if (pixels * 4 <= MAX_CANVAS_PIXELS) {
    return 2;
  }
  return Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / pixels));
}

// Turns the pixels gray and flips them when the image is mostly dark (dark mode, terminals).
// shortcut: decides on the whole-image average, so a mixed light/dark screenshot can flip
// the wrong part; decide per region if that shows up in real use.
export function makeDarkTextOnLight(data) {
  let totalBrightness = 0;
  for (let index = 0; index < data.length; index += 4) {
    const gray = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
    data[index] = gray;
    totalBrightness += gray;
  }

  const isDark = totalBrightness / (data.length / 4) < 128;
  for (let index = 0; index < data.length; index += 4) {
    const gray = isDark ? 255 - data[index] : data[index];
    data[index] = gray;
    data[index + 1] = gray;
    data[index + 2] = gray;
  }
}
