/**
 * Lưu trữ + tìm kiếm full-text — dùng node:sqlite built-in của Node 22+
 * (đã kiểm tra có FTS5), KHÔNG cần module native nào phải compile —
 * tránh hoàn toàn vấn đề ABI mismatch giữa Node và Electron khi đóng gói.
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT,
  ocr_text TEXT,
  so_hieu TEXT,
  loai_van_ban TEXT,
  ngay_ban_hanh TEXT,
  co_quan_ban_hanh TEXT,
  trich_yeu TEXT,
  noi_nhan TEXT,
  nguoi_ky TEXT,
  tags TEXT,
  nguon TEXT,
  drive_file_id TEXT,
  file_path TEXT,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
  ocr_text, so_hieu, trich_yeu, tags, co_quan_ban_hanh,
  content='documents', content_rowid='id',
  tokenize='unicode61 remove_diacritics 0'
);

CREATE TRIGGER IF NOT EXISTS documents_ai AFTER INSERT ON documents BEGIN
  INSERT INTO documents_fts(rowid, ocr_text, so_hieu, trich_yeu, tags, co_quan_ban_hanh)
  VALUES (new.id, new.ocr_text, new.so_hieu, new.trich_yeu, new.tags, new.co_quan_ban_hanh);
END;

CREATE TRIGGER IF NOT EXISTS documents_ad AFTER DELETE ON documents BEGIN
  INSERT INTO documents_fts(documents_fts, rowid, ocr_text, so_hieu, trich_yeu, tags, co_quan_ban_hanh)
  VALUES ('delete', old.id, old.ocr_text, old.so_hieu, old.trich_yeu, old.tags, old.co_quan_ban_hanh);
END;

CREATE TRIGGER IF NOT EXISTS documents_au AFTER UPDATE ON documents BEGIN
  INSERT INTO documents_fts(documents_fts, rowid, ocr_text, so_hieu, trich_yeu, tags, co_quan_ban_hanh)
  VALUES ('delete', old.id, old.ocr_text, old.so_hieu, old.trich_yeu, old.tags, old.co_quan_ban_hanh);
  INSERT INTO documents_fts(rowid, ocr_text, so_hieu, trich_yeu, tags, co_quan_ban_hanh)
  VALUES (new.id, new.ocr_text, new.so_hieu, new.trich_yeu, new.tags, new.co_quan_ban_hanh);
END;
`;

let _db = null;

export function getDb(dbPath) {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  _db = new DatabaseSync(dbPath);
  _db.exec(SCHEMA);
  return _db;
}

const n = (v) => (v === undefined ? null : v); // node:sqlite không bind được undefined

export function insertDocument(db, { filename, ocrText, fields = {}, tags = [], nguon = 'upload', driveFileId = null, filePath = null }) {
  const stmt = db.prepare(`INSERT INTO documents
    (filename, ocr_text, so_hieu, loai_van_ban, ngay_ban_hanh, co_quan_ban_hanh,
     trich_yeu, noi_nhan, nguoi_ky, tags, nguon, drive_file_id, file_path)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const info = stmt.run(
    n(filename),
    n(ocrText),
    n(fields.so_hieu),
    n(fields.loai_van_ban),
    n(fields.ngay_ban_hanh),
    n(fields.co_quan_ban_hanh),
    n(fields.trich_yeu),
    n(fields.noi_nhan),
    n(fields.nguoi_ky),
    JSON.stringify(tags || []),
    n(nguon),
    n(driveFileId),
    n(filePath),
  );
  return Number(info.lastInsertRowid);
}

export function searchDocuments(db, query, limit = 50) {
  let rows;
  if (!query || !query.trim()) {
    rows = db.prepare('SELECT * FROM documents ORDER BY id DESC LIMIT ?').all(limit);
  } else {
    const safe = query.replace(/"/g, '""');
    const ftsQuery = `"${safe}"*`;
    try {
      rows = db
        .prepare(
          `SELECT d.* FROM documents d
           JOIN documents_fts f ON d.id = f.rowid
           WHERE documents_fts MATCH ?
           ORDER BY rank LIMIT ?`,
        )
        .all(ftsQuery, limit);
    } catch {
      const like = `%${query}%`;
      rows = db
        .prepare(
          `SELECT * FROM documents
           WHERE ocr_text LIKE ? OR so_hieu LIKE ? OR trich_yeu LIKE ? OR tags LIKE ?
           ORDER BY id DESC LIMIT ?`,
        )
        .all(like, like, like, like, limit);
    }
  }
  return rows.map((r) => ({ ...r, tags: JSON.parse(r.tags || '[]') }));
}

export function allTags(db) {
  const rows = db.prepare('SELECT tags FROM documents').all();
  const set = new Set();
  for (const r of rows) JSON.parse(r.tags || '[]').forEach((t) => set.add(t));
  return [...set].sort();
}

/** Cây thư mục Năm → Loại việc → Đơn vị, suy từ file_path đã lưu, cho tab "Duyệt theo thư mục". */
export function folderTree(db) {
  const rows = db.prepare('SELECT file_path FROM documents WHERE file_path IS NOT NULL').all();
  const tree = {};
  for (const { file_path: fp } of rows) {
    const parts = fp.split('/'); // vanban/<nam>/<loai>/<donvi>/<file>
    if (parts.length < 5) continue;
    const [, nam, loai, donvi] = parts;
    tree[nam] ??= {};
    tree[nam][loai] ??= {};
    tree[nam][loai][donvi] = (tree[nam][loai][donvi] || 0) + 1;
  }
  return tree;
}

export function stats(db) {
  const total = db.prepare('SELECT COUNT(*) c FROM documents').get().c;
  const byLoai = db.prepare('SELECT loai_van_ban, COUNT(*) c FROM documents GROUP BY loai_van_ban').all();
  const result = {};
  for (const r of byLoai) result[r.loai_van_ban || '(chưa rõ)'] = r.c;
  return { total, byLoai: result };
}
