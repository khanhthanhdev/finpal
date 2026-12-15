/**
 * Typed design tokens for Recharts and semantic status badges.
 * Mirrors apps/web/src/tokens.css so chart/UI code never hardcodes hex values.
 */

export const CHART_COLORS = {
  balance: '#059669',
  buffer: '#d97706',
  zero: '#dc2626',
  deficitFill: 'rgba(254, 202, 202, 0.45)',
  grid: '#e2e8f0',
  inflow: '#10b981',
  outflow: '#94a3b8',
  axisText: '#64748b',
} as const;

export type SemanticTone = 'ok' | 'warn' | 'danger' | 'neutral';

export const BADGE_TONES: Record<SemanticTone, string> = {
  ok: 'bg-status-ok-bg text-status-ok border border-status-ok-border',
  warn: 'bg-status-warn-bg text-status-warn border border-status-warn-border',
  danger: 'bg-status-danger-bg text-status-danger border border-status-danger-border',
  neutral: 'bg-surface-subtle text-ink-secondary border border-border-subtle',
};

export const OUTCOME_TONES: Record<string, SemanticTone> = {
  khong_can_von: 'ok',
  khong_nen_vay_thieu_hut_co_cau: 'danger',
  xu_ly_truoc_khi_vay: 'warn',
  khong_nen_vay_khong_nguon_tra_no: 'danger',
  tai_tro_thieu_hut: 'ok',
  tai_tro_mot_phan_va_von_chu: 'warn',
  chua_du_nguon_tin_dung: 'warn',
};

export const STATE_TONES: Record<string, SemanticTone> = {
  moi_tao: 'neutral',
  da_dong_y: 'neutral',
  da_tinh: 'neutral',
  da_soan: 'neutral',
  cho_duyet: 'warn',
  da_duyet: 'ok',
  da_dong: 'neutral',
};
