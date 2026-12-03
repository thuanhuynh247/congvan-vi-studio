/**
 * server/index.mjs — Local HTTP bridge server cho Công Văn VI Studio.
 * Electron main.mjs spawn tiến trình này, load UI qua http://127.0.0.1:PORT.
 * In ra "CONGVAN_VI_LISTENING=http://host:port" để main.mjs biết server sẵn sàng
 * (đúng pattern đã dùng trong pdf-layout-vi).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

import { ocrImage } from './ocr.mjs';
import { extractFields } from './extractor.mjs';
import { autoTags } from './tagger.mjs';
import { buildDestination } from './foldering.mjs';
import { getDb, insertDocument, searchDocuments, allTags, stats, folderTree } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT || 47124);
const HOST = process.env.HOST || '127.0.0.1';
const UI_DIR = process.env.CONGVAN_DESKTOP_UI_DIR || path.resolve(__dirname, '..', 'app');
const DATA_DIR = process.env.CONGVAN_DATA_DIR || path.resolve(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = getDb(path.join(DATA_DIR, 'congvan.db'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function serveStatic(req, res, urlPath) {
  let rel = urlPath === '/' ? '/index.html' : urlPath;
  const filePath = path.join(UI_DIR, rel);
  if (!filePath.startsWith(UI_DIR)) { res.writeHead(403); res.end(); return; }
  try {
    const data = fs.readFileSync(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

// Parse multipart/form-data rất đơn giản (chỉ 1 file, đủ cho nhu cầu upload ảnh công văn)
function parseMultipart(buf, contentType) {
  const boundaryMatch = /boundary=(.+)$/.exec(contentType);
  if (!boundaryMatch) throw new Error('Không tìm thấy boundary');
  const boundary = `--${boundaryMatch[1]}`;
  const parts = buf.toString('binary').split(boundary);
  for (const part of parts) {
    const m = /name="file"; filename="([^"]+)"/.exec(part);
    if (!m) continue;
    const filename = m[1];
    const headerEnd = part.indexOf('\r\n\r\n');
    const fileDataBinary = part.slice(headerEnd + 4, part.lastIndexOf('\r\n'));
    const fileBuf = Buffer.from(fileDataBinary, 'binary');
    return { filename, buffer: fileBuf };
  }
  throw new Error('Không có file trong request');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, version: '1.0.0' });
    }

    if (url.pathname === '/api/ocr' && req.method === 'POST') {
      const body = await readBody(req);
      const contentType = req.headers['content-type'] || '';
      const { filename, buffer } = parseMultipart(body, contentType);
      const ext = path.extname(filename) || '.png';
      const savedName = `${randomUUID()}${ext}`;
      const savedPath = path.join(UPLOAD_DIR, savedName);
      fs.writeFileSync(savedPath, buffer);

      const lang = url.searchParams.get('lang') || 'vie';
      const { text, elapsedMs } = await ocrImage(savedPath, { lang });
      const fields = extractFields(text);
      const tags = autoTags(text, fields);

      return sendJson(res, 200, {
        ok: true,
        filename,
        savedPath,
        text,
        elapsedMs,
        fields,
        tags,
      });
    }

    if (url.pathname === '/api/documents' && req.method === 'POST') {
      const body = await readBody(req);
      const payload = JSON.parse(body.toString('utf8'));
      const fields = payload.fields || {};

      // "Tra cứu 5 giây": xếp file vào cây thư mục 3 tầng Năm/Loại việc/Đơn vị
      // + đặt tên chuẩn [YYYY-MM-DD]_[SoHieu], thay vì dồn hết vào 1 thư mục.
      let filePath = null;
      const originalExt = path.extname(payload.filename || '') || '.png';
      const dest = buildDestination(fields, originalExt);
      const absDestDir = path.join(DATA_DIR, ...dest.folderSegments);
      const absDestPath = path.join(absDestDir, dest.fileName);
      if (payload.savedPath && fs.existsSync(payload.savedPath)) {
        fs.mkdirSync(absDestDir, { recursive: true });
        fs.copyFileSync(payload.savedPath, absDestPath);
        filePath = dest.relativePath;
      }

      const id = insertDocument(db, {
        filename: payload.filename,
        ocrText: payload.text,
        fields,
        tags: payload.tags || [],
        nguon: payload.nguon || 'upload',
        filePath,
      });
      return sendJson(res, 200, { ok: true, id, filePath });
    }

    if (url.pathname === '/api/documents' && req.method === 'GET') {
      const q = url.searchParams.get('q') || '';
      const docs = searchDocuments(db, q);
      return sendJson(res, 200, { ok: true, docs });
    }

    if (url.pathname === '/api/tags' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, tags: allTags(db) });
    }

    if (url.pathname === '/api/stats' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, ...stats(db) });
    }

    if (url.pathname === '/api/folders' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, tree: folderTree(db) });
    }

    // static UI
    if (req.method === 'GET') {
      return serveStatic(req, res, url.pathname);
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  // Dòng này main.mjs đọc để biết server đã sẵn sàng + lấy đúng URL/port
  console.log(`CONGVAN_VI_LISTENING=http://${HOST}:${PORT}`);
});
