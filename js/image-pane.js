// The image pane: takes an image by paste, drop or file picker, and shows it.
import { shortcutKey } from './device.js';
import { byId } from './page.js';

const dropZone = byId('drop-zone');
const fileInput = byId('file-input');
const previewFrame = byId('preview-frame');
const preview = byId('preview');

export function showImage(file) {
  URL.revokeObjectURL(preview.src);
  preview.src = URL.createObjectURL(file);
  previewFrame.hidden = false;
  dropZone.classList.add('has-image');
}

export function hideImage() {
  URL.revokeObjectURL(preview.src); // Or the browser keeps the image in memory.
  preview.removeAttribute('src');
  previewFrame.hidden = true;
  dropZone.classList.remove('has-image');
}

export function showScanning(isScanning) {
  dropZone.classList.toggle('is-scanning', isScanning);
}

// onImage receives the image file, onOtherFile is called for a file that is not an image.
export function listenForImages({ onImage, onOtherFile }) {
  const take = (files) => {
    const image = files.find((file) => file.type.startsWith('image/'));
    if (image) {
      onImage(image);
    } else if (files.length > 0) {
      onOtherFile();
    }
  };

  document.addEventListener('paste', (event) => {
    const image = [...(event.clipboardData?.files ?? [])].find((file) => file.type.startsWith('image/'));
    if (!image || isPastingText(event)) {
      return; // Normal text paste keeps working.
    }
    event.preventDefault();
    onImage(image);
  });

  fileInput.addEventListener('change', () => {
    const files = [...fileInput.files];
    fileInput.value = ''; // Allows choosing the same file again.
    take(files);
  });

  listenForDrops(take);
}

// Excel and Word copy a picture of the text next to the text itself. In a text box, the
// text is what the person wants.
function isPastingText(event) {
  return event.target instanceof HTMLTextAreaElement && event.clipboardData.types.includes('text/plain');
}

// Accepts drops anywhere, so a missed drop does not open the image in the tab.
function listenForDrops(take) {
  // Counts enter and leave events, because they also fire when the pointer moves between
  // child elements.
  let dragDepth = 0;
  const setDragDepth = (depth) => {
    dragDepth = Math.max(0, depth);
    dropZone.classList.toggle('is-dragging', dragDepth > 0);
  };
  const onFileDrag = (type, handle) => {
    document.addEventListener(type, (event) => {
      if (event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        handle(event);
      }
    });
  };

  onFileDrag('dragenter', () => setDragDepth(dragDepth + 1));
  onFileDrag('dragleave', () => setDragDepth(dragDepth - 1));
  onFileDrag('dragover', () => {});
  onFileDrag('drop', (event) => {
    setDragDepth(0);
    take([...event.dataTransfer.files]);
  });
}

byId('paste-key').textContent = shortcutKey;
