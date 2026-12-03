/**
 * Trích xuất trường dữ liệu có cấu trúc từ text OCR thô của công văn/
 * quyết định/thông báo tiếng Việt — regex thuần, không cần mạng.
 * (Port từ core/extractor.py của bản Python, đã test chính xác 100%
 * trên công văn mẫu.)
 */

const LOAI_VAN_BAN_PATTERNS = [
  ['Công văn', /\bCÔNG\s*VĂN\b/i],
  ['Quyết định', /\bQUYẾT\s*ĐỊNH\b/i],
  ['Thông báo', /\bTHÔNG\s*BÁO\b/i],
  ['Tờ trình', /\bTỜ\s*TRÌNH\b/i],
  ['Báo cáo', /\bBÁO\s*CÁO\b/i],
  ['Kế hoạch', /\bKẾ\s*HOẠCH\b/i],
  ['Chỉ thị', /\bCHỈ\s*THỊ\b/i],
  ['Nghị quyết', /\bNGHỊ\s*QUYẾT\b/i],
  ['Biên bản', /\bBIÊN\s*BẢN\b/i],
  ['Hợp đồng', /\bHỢP\s*ĐỒNG\b/i],
];

const SO_HIEU_RE = /Số\s*[:.]?\s*([0-9A-Za-zÀ-ỹ\-/.]+)/i;
const NGAY_RE = /ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i;
const TRICH_YEU_RE = /V\/v\s*[:.]?\s*(.+)/i;
const KINH_GUI_RE = /Kính\s*gửi\s*[:.]?\s*(.+)/i;

export function extractFields(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const result = {
    so_hieu: null,
    loai_van_ban: null,
    ngay_ban_hanh: null,
    co_quan_ban_hanh: null,
    trich_yeu: null,
    noi_nhan: null,
    nguoi_ky: null,
  };

  for (const [ten, pattern] of LOAI_VAN_BAN_PATTERNS) {
    if (pattern.test(text)) {
      result.loai_van_ban = ten;
      break;
    }
  }

  let m = SO_HIEU_RE.exec(text);
  if (m) result.so_hieu = m[1].trim().replace(/[.,]+$/, '');

  m = NGAY_RE.exec(text);
  if (m) {
    const [, d, mo, y] = m;
    result.ngay_ban_hanh = `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
  }

  const coQuanLines = [];
  for (const l of lines.slice(0, 6)) {
    if (l.toUpperCase().includes('CỘNG HÒA')) break;
    const letters = [...l].filter((c) => /\p{L}/u.test(c));
    const upperCount = letters.filter((c) => c === c.toUpperCase() && c !== c.toLowerCase()).length;
    if (letters.length && upperCount / letters.length > 0.8) coQuanLines.push(l);
  }
  if (coQuanLines.length) result.co_quan_ban_hanh = coQuanLines.join(' - ');

  m = TRICH_YEU_RE.exec(text);
  if (m) result.trich_yeu = m[1].trim().replace(/\.$/, '');

  m = KINH_GUI_RE.exec(text);
  if (m) result.noi_nhan = m[1].trim().replace(/\.$/, '');

  if (lines.length) {
    const last = lines[lines.length - 1];
    const words = last.split(/\s+/);
    if (words.length > 1 && words.length <= 5 && last !== last.toUpperCase()) {
      result.nguoi_ky = last;
    }
  }

  return result;
}
