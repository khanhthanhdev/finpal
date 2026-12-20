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
  khong_nen_vay_thieu_hut_co_cau: 'Chưa đề xuất cho vay: thiếu hụt kéo dài, chưa có nguồn trả nợ',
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
  1: 'kịp hạn, đủ vốn',
  2: 'kịp hạn, đủ một phần',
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
  da_thu_hoi: 'Khách đã thu hồi đồng ý',
};

// engine.workflow.CONSENT_CHANNELS: how the customer gave the RM consent outside the system.
export const CHANNEL_LABELS: Record<string, string> = { giay: 'Văn bản giấy', dien_thoai: 'Điện thoại' };

// AdvisoryCase.tasks: what a case waits on, by kind.
export const TASK_LABELS: Record<string, string> = {
  soan: 'Yêu cầu soạn bản tư vấn',
  duyet: 'Duyệt bản tư vấn',
  gui: 'Gửi khách hàng',
  soan_lai: 'Soạn lại theo phương án mới',
  xac_minh: 'Xác minh giấy tờ',
  xac_nhan_gia_han: 'Hỏi nhà cung cấp gia hạn',
  xac_nhan_thu_som: 'Hỏi người mua trả sớm',
  nhap_eta: 'Ghi ngày phản hồi dự kiến',
  ban_giao: 'Chuyển thẩm định',
  ra_lai: 'Rà soát lại sau khi chuyển',
  thu_hoi: 'Khách thu hồi đồng ý',
  y_kien: 'Ghi ý kiến thẩm định',
  dong_y: 'Đồng ý cho ngân hàng dùng dữ liệu',
  nop_giay_to: 'Nộp giấy tờ',
  nhan_khuyen_nghi: 'Nhận khuyến nghị từ RM',
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  can_lam: 'Cần làm',
  da_hen: 'Đã hẹn nộp',
  cho: 'Chờ ngân hàng',
  xong: 'Xong',
};

// AdvisoryCase.documents: a checklist document's status.
export const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  co_san: 'Đã có trong hồ sơ',
  thieu: 'Còn thiếu',
  chua_kiem: 'Chưa xác minh',
  hen_nop: 'Hẹn nộp',
  cho_xac_minh: 'Chờ RM xác minh',
  can_bo_sung: 'Cần bổ sung',
  da_xac_minh: 'Đã xác minh',
};

// engine.workflow.NEED_PURPOSES: what the customer says the money is for (BR-39).
export const NEED_PURPOSE_LABELS: Record<string, string> = {
  tra_nha_cung_cap: 'Trả nhà cung cấp',
  nhap_hang: 'Nhập hàng, nguyên liệu',
  tra_luong: 'Trả lương',
  thuc_hien_don_hang: 'Thực hiện đơn hàng',
  khac: 'Mục đích khác',
};

// engine.actions.SKIP_REASONS: why an N rule found no action.
export const SKIP_REASON_LABELS: Record<string, string> = {
  khong_thieu_von: 'Hồ sơ không thiếu vốn, nên không cần dời khoản nào',
  khong_co_hoa_don_den_han: 'Không có hóa đơn nhà cung cấp nào đến hạn trước tuần thấp nhất',
  nam_trong_chi_thuong_xuyen: 'Hóa đơn đến hạn nằm trong mức chi thường xuyên: dời nó không đổi dòng tiền tuần',
  khong_giam_nhu_cau: 'Có chứng từ để đề nghị, nhưng dời nó không làm nhu cầu vốn giảm',
  khong_co_hoa_don_da_xac_nhan:
    'Chưa có hóa đơn bán hàng nào người mua đã xác nhận công nợ và đến hạn sau khi thiếu hụt bắt đầu',
  nam_trong_thu_thuong_xuyen: 'Hóa đơn nằm trong mức thu thường xuyên: thu sớm không đổi dòng tiền tuần',
  khong_lo_van_hanh: 'Lợi nhuận gộp đã đủ bù chi phí vận hành',
};

// H03 (DR-08): a counterparty's answer, and the main plan it leads to.
export const PARTNER_RESPONSE_LABELS: Record<string, string> = {
  chua_xac_nhan: 'Chờ phản hồi',
  dong_y: 'Đã đồng ý',
  tu_choi: 'Đã từ chối',
};
export const PLAN_LABELS: Record<string, string> = {
  phi_tin_dung: 'Biện pháp không cần vay',
  khoan_vay: 'Vay theo phương án đề xuất',
  khong_vay: 'Không vay',
};

// H01 timings (Decision Rules DR-12, DR-13).
export const TIMING_LABELS: Record<string, string> = {
  khong_ap_dung: 'Không áp dụng: không có phương án vay',
  tre_han: 'Không kịp hạn thanh toán dù phản hồi ngay',
  chua_xac_dinh: 'Chưa biết có kịp hạn thanh toán',
  xac_minh_truoc: 'Kịp hạn: xác minh trước khi giải ngân',
  du_phong_song_song: 'Có thể trễ hạn: chuẩn bị phương án dự phòng',
};

// H02 intake levels (DR-01, DR-02, DR-05).
export const LEVEL_LABELS: Record<number, string> = {
  1: 'Bước 1/3 · Tiếp nhận',
  2: 'Bước 2/3 · Rà soát sơ bộ',
  3: 'Bước 3/3 · Đủ điều kiện chuyển thẩm định',
};

// The case's advisory scope (Problem.md): a neutral market comparison, or VPBank's products only.
export const SCOPE_LABELS: Record<string, string> = {
  thi_truong: 'Tư vấn mọi ngân hàng',
  chi_vpbank: 'Chỉ sản phẩm VPBank',
};

// Who wrote each automatic audit entry, by the actor id the log records.
export const AUTO_ACTOR_LABELS: Record<string, string> = {
  'rule-engine': 'Hệ thống tính toán',
  'drafting-agent': 'Trợ lý AI soạn nháp',
  'output-check': 'Hệ thống kiểm tra bản nháp',
};

export const ROLE_LABELS: Record<string, string> = {
  rm: 'Quản lý quan hệ khách hàng',
  tham_dinh: 'Thẩm định',
  khach_hang: 'Khách hàng',
};
