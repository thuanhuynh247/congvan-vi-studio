import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractFields } from '../server/extractor.mjs';
import { autoTags } from '../server/tagger.mjs';
import { buildDestination, classifyLoaiViec, sanitizeSegment } from '../server/foldering.mjs';

const SAMPLE_TEXT = `TẬP ĐOÀN DỆT MAY VIỆT NAM
CÔNG TY CỔ PHẦN VINATEX PHÚ HƯNG
CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập - Tự do - Hạnh phúc
Huế, ngày 02 tháng 12 năm 2026
Số: 215/CV-VPH
CÔNG VĂN
V/v báo cáo tình hình sản xuất kinh doanh tháng 11/2026
Kính gửi: Ban Kiểm soát Công ty Cổ phần Vinatex Phú Hưng
Thực hiện quy chế hoạt động của Ban Kiểm soát...
1. Doanh thu tháng 11/2026 đạt 78,5 tỷ đồng.
TỔNG GIÁM ĐỐC
Nguyễn Văn An`;

test('extractFields trích đúng các trường cơ bản', () => {
  const fields = extractFields(SAMPLE_TEXT);
  assert.equal(fields.so_hieu, '215/CV-VPH');
  assert.equal(fields.loai_van_ban, 'Công văn');
  assert.equal(fields.ngay_ban_hanh, '02/12/2026');
  assert.equal(fields.nguoi_ky, 'Nguyễn Văn An');
  assert.match(fields.trich_yeu, /báo cáo tình hình sản xuất kinh doanh/);
});

test('autoTags gắn đúng nhóm tag theo nội dung', () => {
  const fields = extractFields(SAMPLE_TEXT);
  const tags = autoTags(SAMPLE_TEXT, fields);
  assert.ok(tags.includes('Công văn'));
  assert.ok(tags.includes('Tài chính - Kế toán'));
  assert.ok(tags.includes('Năm 2026'));
});

test('classifyLoaiViec mã hoá đúng Tầng 2 theo loại văn bản', () => {
  assert.equal(classifyLoaiViec('Nghị quyết'), '01_NghiQuyet');
  assert.equal(classifyLoaiViec('Công văn'), '04_CongVan');
  assert.equal(classifyLoaiViec('Loại lạ không có trong danh sách'), '00_Khac');
  assert.equal(classifyLoaiViec(null), '00_Khac');
});

test('sanitizeSegment bỏ ký tự cấm trên Windows, giữ dấu tiếng Việt', () => {
  assert.equal(sanitizeSegment('Ban Kiểm soát / Phú Hưng', 'X'), 'Ban Kiểm soát - Phú Hưng');
  assert.equal(sanitizeSegment('', 'ChuaPhanLoai'), 'ChuaPhanLoai');
  assert.equal(sanitizeSegment(null, 'ChuaPhanLoai'), 'ChuaPhanLoai');
});

test('buildDestination xếp đúng cây 3 tầng Năm/Loại việc/Đơn vị + tên file chuẩn', () => {
  const fields = extractFields(SAMPLE_TEXT);
  const dest = buildDestination(fields, '.png');
  assert.deepEqual(dest.folderSegments, [
    'vanban',
    '2026',
    '04_CongVan',
    'TẬP ĐOÀN DỆT MAY VIỆT NAM - CÔNG TY CỔ PHẦN VINATEX PHÚ HƯNG',
  ]);
  assert.equal(dest.fileName, '[2026-12-02]_[215-CV-VPH].png');
});

test('buildDestination rơi về ChuaXacDinh khi thiếu ngày ban hành', () => {
  const dest = buildDestination({}, '.jpg');
  assert.equal(dest.folderSegments[1], 'ChuaXacDinh');
  assert.equal(dest.fileName, '[ChuaXacDinh]_[ChuaCoSoHieu].jpg');
});
