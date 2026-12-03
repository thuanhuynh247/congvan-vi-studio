import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractFields } from '../server/extractor.mjs';
import { autoTags } from '../server/tagger.mjs';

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
