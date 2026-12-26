/* ===== IMAGE2TEXT: static dev server (LOCAL PREVIEW ONLY) =====
 *
 * GitHub Pages serves the very same files in production. This server is only here to
 * preview the site locally:  node server.js
 *
 * It listens on this computer only, never serves dotfiles (such as .git) and never serves
 * anything outside this folder.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// 8770 unless a port is given: `node server.js 8771` or the PORT environment variable.
// The browser keeps the service worker and the saved models per port, so this port must
// not be shared with another project.
const PORT = Number(process.env.PORT || process.argv[2]) || 8770;
const HOST = '127.0.0.1';
const PUBLIC_FOLDER = __dirname;

// Browsers refuse to run .mjs and .js modules that do not arrive as JavaScript.
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.gz': 'application/gzip',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function sendText(response, statusCode, message) {
  response.writeHead(statusCode, { 'Content-Type': MIME['.txt'] });
  response.end(message);
}

// Maps a request URL to a file inside PUBLIC_FOLDER, or returns null when the path is
// malformed, hidden or outside it.
function resolveRequestPath(requestUrl) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (urlPath.includes('\0')) return null;
  if (urlPath.endsWith('/')) urlPath += 'index.html';

  const filePath = path.resolve(PUBLIC_FOLDER, `.${urlPath}`);
  const relativePath = path.relative(PUBLIC_FOLDER, filePath);
  const isOutside = relativePath.startsWith('..') || path.isAbsolute(relativePath);
  const isHidden = relativePath.split(path.sep).some((segment) => segment.startsWith('.'));
  return isOutside || isHidden ? null : filePath;
}

const server = http.createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(response, 405, 'Method not allowed');
    return;
  }

  const filePath = resolveRequestPath(request.url);
  if (!filePath) {
    sendText(response, 404, 'Not found');
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      sendText(response, 404, 'Not found');
      return;
    }

    // As on GitHub Pages, an unchanged file is answered with 304 and is not sent again.
    const entityTag = `"${stats.size.toString(16)}-${Math.trunc(stats.mtimeMs).toString(16)}"`;
    const headers = { 'Cache-Control': 'no-cache', ETag: entityTag };
    if (request.headers['if-none-match'] === entityTag) {
      response.writeHead(304, headers);
      response.end();
      return;
    }

    response.writeHead(200, {
      ...headers,
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stats.size,
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    const file = fs.createReadStream(filePath);
    file.on('error', () => response.destroy());
    response.on('close', () => file.destroy());
    file.pipe(response);
  });
});

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${PORT} is already in use. Try another one: node server.js ${PORT + 1}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ========================================');
  console.log('   IMAGE2TEXT');
  console.log('  ========================================');
  console.log(`   Local preview: http://localhost:${PORT}`);
  console.log('   Production:    GitHub Pages (static files)');
  console.log('  ========================================');
  console.log('');
});
