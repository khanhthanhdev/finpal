const vnd = new Intl.NumberFormat('vi-VN');

export const formatVnd = (value: number) => `${vnd.format(value)} ₫`;

// Short axis labels: 1.250.000.000 -> "1,3 tỷ", 85.000.000 -> "85 tr".
export function shortVnd(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
  if (abs >= 1e6) return `${Math.round(value / 1e6).toLocaleString('vi-VN')} tr`;
  return vnd.format(value);
}

export const STATE_LABELS: Record<string, string> = {
  moi_tao: 'Mới tạo',
  da_dong_y: 'Đã ghi nhận đồng ý',
  da_tinh: 'Đã tính toán',
  da_soan: 'Đã soạn nháp',
  cho_duyet: 'Chờ RM duyệt',
  da_duyet: 'RM đã duyệt',
  da_dong: 'Đã đóng',
};

export const ROLE_LABELS: Record<string, string> = {
  rm: 'Quản lý quan hệ khách hàng',
  tham_dinh: 'Thẩm định',
  khach_hang: 'Khách hàng',
};
