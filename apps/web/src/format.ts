const vnd = new Intl.NumberFormat('vi-VN');

// The figure alone, for layouts that set the ₫ sign apart: 3044578000 -> "3.044.578.000".
export const formatAmount = (value: number) => vnd.format(value);

export const formatVnd = (value: number) => `${formatAmount(value)} ₫`;

// Short axis labels: 1.250.000.000 -> "1,3 tỷ", 85.000.000 -> "85 tr".
export function shortVnd(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
  if (abs >= 1e6) return `${Math.round(value / 1e6).toLocaleString('vi-VN')} tr`;
  return vnd.format(value);
}

// A ratio the API sends as a decimal string: "0.1036" -> "10,36%".
export const formatPct = (ratio: string) =>
  `${(Number(ratio) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

// "2027-04-28" -> "28/04/2027".
export const formatDate = (iso: string) => iso.split('-').reverse().join('/');

// A logged ISO timestamp in local time: "17/12/2026 14:05".
export function formatDateTime(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${date} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
}

// The appraiser's stances, in the order the form offers them (engine.workflow.OPINION_STANCES).
export const OPINION_LABELS: Record<string, string> = {
  dong_y: 'Đồng ý',
  luu_y: 'Có lưu ý',
  khong_dong_y: 'Không đồng ý',
};

export const OUTCOME_LABELS: Record<string, string> = {
  khong_can_von: 'Chưa cần thêm vốn',
  khong_nen_vay_thieu_hut_co_cau: 'Tạm dừng khuyến nghị vay: thiếu hụt có tính cơ cấu',
  xu_ly_truoc_khi_vay: 'Xử lý điều kiện trước khi lập hồ sơ vay',
  khong_nen_vay_khong_nguon_tra_no: 'Không nên vay: chưa có nguồn trả nợ',
  tai_tro_thieu_hut: 'Nên tài trợ phần thiếu hụt',
  tai_tro_mot_phan_va_von_chu: 'Tài trợ một phần, phần còn lại bằng vốn chủ',
  chua_du_nguon_tin_dung: 'Chưa có phương án tín dụng phủ đủ nhu cầu',
};

// What each rule checks, shown next to its id where a product is blocked or dropped.
export const RULE_LABELS: Record<string, string> = {
  E01b: 'Đối tượng khách hàng',
  E02a: 'Nợ quá hạn',
  E02b: 'Nhóm nợ CIC',
  E03: 'Thời gian hoạt động',
  E04: 'Doanh thu tối thiểu',
  E05: 'Ngành áp dụng',
  E06a: 'Hóa đơn điện tử',
  E06b: 'Ngân hàng chính',
  E07: 'Chương trình tài trợ chuỗi',
  E08a: 'Tài sản bảo đảm cứng',
  E08b: 'Hàng tồn kho hoặc tài sản bảo đảm',
  E08c: 'Tài sản nông nghiệp',
  E09a: 'Nguồn tài trợ tương ứng',
  E09b: 'Doanh thu sàn đang chờ về',
  E10: 'Điều kiện cấp không tài sản bảo đảm',
  P02: 'Chưa có nguồn trả nợ',
  P07: 'Dưới số tiền tối thiểu',
  P08: 'Vượt kỳ hạn tối đa',
};

export const TIER_LABELS: Record<number, string> = {
  1: 'kịp hạn và phủ đủ nhu cầu',
  2: 'kịp hạn, phủ một phần',
  3: 'trễ hạn',
};

export const COLLATERAL_LABELS: Record<string, string> = {
  khong: 'Không yêu cầu',
  cung: 'Tài sản cứng',
  hang_ton: 'Hàng tồn kho',
  tuy_chon: 'Tùy chọn',
  dat_nong_nghiep: 'Đất nông nghiệp',
};

export const SOURCE_LABELS: Record<string, string> = {
  khoan_phai_thu: 'Khoản phải thu',
  don_hang: 'Đơn hàng',
  chung_tu_xuat: 'Chứng từ xuất khẩu',
  san_tmdt: 'Doanh thu sàn',
  nong_san: 'Vụ thu hoạch',
  dong_tien_hoi_phuc: 'Dòng tiền hồi phục',
};

export const STATE_LABELS: Record<string, string> = {
  moi_tao: 'Mới tạo',
  da_dong_y: 'Đã ghi nhận đồng ý',
  da_tinh: 'Đã tính toán',
  da_soan: 'Đã soạn nháp',
  cho_duyet: 'Chờ RM duyệt',
  da_duyet: 'Đã duyệt, chưa gửi',
  da_gui: 'Đã gửi khách hàng',
  da_dong: 'Đã đóng',
};

export const ROLE_LABELS: Record<string, string> = {
  rm: 'Quản lý quan hệ khách hàng',
  tham_dinh: 'Thẩm định',
  khach_hang: 'Khách hàng',
};
