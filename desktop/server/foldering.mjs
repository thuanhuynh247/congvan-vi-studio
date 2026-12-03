/**
 * foldering.mjs — "Tra cứu 5 giây": tự động xếp công văn vào cây thư mục
 * 3 tầng chuẩn văn phòng (Năm / Loại việc / Đơn vị) và đặt tên file chuẩn
 * [YYYY-MM-DD]_[SoHieu], để không bao giờ phải dồn file vào 1 chỗ rồi lạc.
 *
 * Tầng 1 — Năm: lấy từ ngày ban hành đã trích xuất (OCR), rơi về
 *   "ChuaXacDinh" nếu không đọc được ngày.
 * Tầng 2 — Loại việc: suy từ loại văn bản (regex trong extractor.mjs),
 *   mã hoá theo đúng kiểu "01_NghiQuyet", "02_KeHoach"... như cách đặt tên
 *   văn phòng vẫn dùng.
 * Tầng 3 — Đơn vị: cơ quan ban hành đã trích xuất, rút gọn thành tên
 *   thư mục an toàn (bỏ ký tự đặc biệt), rơi về "ChuaPhanLoai" nếu trống.
 */
import path from 'node:path';

// Mã hoá Tầng 2 theo đúng các loại_van_ban mà extractor.mjs nhận diện được.
const LOAI_VIEC_CODE = {
  'Nghị quyết': '01_NghiQuyet',
  'Kế hoạch': '02_KeHoach',
  'Báo cáo': '03_BaoCao',
  'Công văn': '04_CongVan',
  'Quyết định': '05_QuyetDinh',
  'Thông báo': '06_ThongBao',
  'Tờ trình': '07_ToTrinh',
  'Chỉ thị': '08_ChiThi',
  'Biên bản': '09_BienBan',
  'Hợp đồng': '10_HopDong',
};
const LOAI_VIEC_KHAC = '00_Khac';

export function classifyLoaiViec(loaiVanBan) {
  return LOAI_VIEC_CODE[loaiVanBan] || LOAI_VIEC_KHAC;
}

/** Bỏ ký tự không hợp lệ trong tên thư mục/file Windows, giữ nguyên dấu tiếng Việt. */
export function sanitizeSegment(raw, fallback) {
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/[\\/:*?"<>|]/g, '-') // ký tự Windows cấm
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[.\s]+$/, ''); // Windows không cho thư mục kết thúc bằng dấu chấm/khoảng trắng
  return cleaned || fallback;
}

/** "DD/MM/YYYY" -> { year: "YYYY", iso: "YYYY-MM-DD" }; null nếu không đọc được. */
export function parseNgayBanHanh(ngayBanHanh) {
  if (!ngayBanHanh) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ngayBanHanh.trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  return { year: y, iso: `${y}-${mo}-${d}` };
}

/**
 * Tính đường dẫn thư mục 3 tầng (mảng segment, chưa join) + tên file chuẩn
 * theo quy ước [YYYY-MM-DD]_[SoHieu].ext, từ các trường đã trích xuất OCR.
 */
export function buildDestination(fields = {}, originalExt = '.png') {
  const parsed = parseNgayBanHanh(fields.ngay_ban_hanh);
  const year = parsed ? parsed.year : 'ChuaXacDinh';
  const loaiCode = classifyLoaiViec(fields.loai_van_ban);
  const donVi = sanitizeSegment(fields.co_quan_ban_hanh, 'ChuaPhanLoai');

  const datePart = parsed ? parsed.iso : 'ChuaXacDinh';
  const soHieuPart = sanitizeSegment(fields.so_hieu, 'ChuaCoSoHieu').replace(/\//g, '-');
  const fileName = `[${datePart}]_[${soHieuPart}]${originalExt}`;

  return {
    folderSegments: ['vanban', year, loaiCode, donVi],
    fileName,
    relativePath: path.posix.join('vanban', year, loaiCode, donVi, fileName),
  };
}
