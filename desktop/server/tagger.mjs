/**
 * Gắn tag tự động cho công văn dựa trên nội dung + trường đã trích xuất.
 * (Port từ core/tagger.py — đã test cho ra tag hợp lý trên công văn mẫu.)
 */

const KEYWORD_TAGS = {
  'Tài chính - Kế toán': [/doanh thu/i, /chi phí/i, /lợi nhuận/i, /ngân sách/i, /quyết toán/i, /tài chính/i],
  'Sản xuất': [/sản lượng/i, /phân xưởng/i, /PX1/i, /PX2/i, /sợi/i, /bông/i, /máy móc/i],
  'Nhân sự': [/nhân sự/i, /tuyển dụng/i, /lương/i, /bảo hiểm/i, /nghỉ việc/i, /khen thưởng/i, /kỷ luật/i],
  'Kiểm soát nội bộ': [/kiểm soát/i, /kiểm toán/i, /thanh tra/i, /rủi ro/i],
  'An toàn lao động': [/an toàn lao động/i, /PCCC/i, /5S/i, /tai nạn/i],
  'Hành chính - Văn thư': [/công văn/i, /thông báo/i, /lưu hành nội bộ/i],
  'Hợp đồng - Pháp lý': [/hợp đồng/i, /pháp lý/i, /tranh chấp/i, /khiếu nại/i],
  'Chiến lược - Kế hoạch': [/kế hoạch/i, /chiến lược/i, /lộ trình/i, /mục tiêu/i],
};

const MUC_DO_KHAN = {
  'Khẩn': [/\bkhẩn\b/i, /hỏa tốc/i, /\bgấp\b/i],
  'Mật': [/\bmật\b/i, /tối mật/i, /tuyệt mật/i],
};

export function autoTags(text, fields = {}) {
  const tags = [];

  if (fields.loai_van_ban) tags.push(fields.loai_van_ban);

  for (const [tag, patterns] of Object.entries(KEYWORD_TAGS)) {
    if (patterns.some((p) => p.test(text))) tags.push(tag);
  }
  for (const [tag, patterns] of Object.entries(MUC_DO_KHAN)) {
    if (patterns.some((p) => p.test(text))) tags.push(tag);
  }
  if (fields.ngay_ban_hanh) {
    const nam = fields.ngay_ban_hanh.split('/').pop();
    tags.push(`Năm ${nam}`);
  }

  return [...new Set(tags)];
}
