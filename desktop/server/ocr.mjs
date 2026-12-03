/**
 * Module OCR cho Công Văn VI Studio — chạy 100% local, offline.
 *
 * Dùng Tesseract.js (thuần JS + WebAssembly), không cần cài Tesseract
 * native, không cần mạng sau lần cài đầu tiên (core .wasm + traineddata
 * tiếng Việt/Anh đã đóng gói sẵn trong thư mục vendor/).
 */
import { createWorker } from 'tesseract.js';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

let _worker = null;
let _workerLang = null;

function resolveVendorDir() {
  // Khi đóng gói (electron-builder), vendor/ nằm trong resources/.
  // Khi chạy dev, vendor/ nằm cạnh server/.
  const packaged = path.join(process.resourcesPath || '', 'vendor');
  if (process.resourcesPath && fs.existsSync(packaged)) return packaged;
  return path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'vendor');
}

async function getWorker(lang = 'vie') {
  if (_worker && _workerLang === lang) return _worker;
  if (_worker) await _worker.terminate();

  const vendorDir = resolveVendorDir();
  const cacheDir = path.join(os.tmpdir(), 'congvan-vi-studio-tess-cache');
  fs.mkdirSync(cacheDir, { recursive: true });

  // Lưu ý: "corePath" KHÔNG có tác dụng trên Node (tesseract.js chỉ dùng
  // corePath ở môi trường browser); trên Node nó luôn require() gói
  // "tesseract.js-core" trong node_modules — vì vậy node_modules/tesseract.js
  // + node_modules/tesseract.js-core phải được đóng gói cùng server/ (xem
  // electron-builder.yml, files: không asar để resolve module chạy đúng).
  // "langPath" thì CÓ tác dụng thật trên Node — trỏ vào traineddata local
  // trong vendor/tessdata để không phải tải qua mạng.
  _worker = await createWorker(lang, 1, {
    langPath: path.join(vendorDir, 'tessdata'),
    gzip: false,
    cachePath: cacheDir,
  });
  _workerLang = lang;
  return _worker;
}

/**
 * OCR 1 file ảnh (png/jpg). Với PDF nhiều trang, xử lý từng trang đã
 * convert ảnh ở lớp gọi (server/pdf.mjs).
 * @param {string} imagePath
 * @param {{lang?: string}} opts
 * @returns {Promise<{text: string, elapsedMs: number, lang: string}>}
 */
export async function ocrImage(imagePath, opts = {}) {
  const lang = opts.lang || 'vie';
  const t0 = Date.now();
  const worker = await getWorker(lang);
  const { data } = await worker.recognize(imagePath);
  return { text: (data.text || '').trim(), elapsedMs: Date.now() - t0, lang };
}

export async function shutdownOcr() {
  if (_worker) {
    await _worker.terminate();
    _worker = null;
  }
}
