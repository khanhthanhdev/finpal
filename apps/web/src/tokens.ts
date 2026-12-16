/**
 * Typed design tokens for Recharts and status chips.
 * Mirrors apps/web/src/tokens.css so chart/UI code never hardcodes hex values.
 */

// The accent draws the balance; everything else is grey except the zero line, the one figure that is bad news.
export const CHART_COLORS = {
  balance: '#5266eb',
  buffer: '#9696a3',
  zero: '#c03a6b',
  deficitFill: 'rgba(192, 58, 107, 0.06)',
  grid: '#eceef2',
  axisText: '#6b6b7b',
} as const;

export type SemanticTone = 'ok' | 'warn' | 'danger' | 'neutral' | 'info';

// A pale chip fill with a readable ink. Used for chips and small notices, never for whole cards.
export const BADGE_TONES: Record<SemanticTone, string> = {
  ok: 'bg-mint text-mint-ink border border-mint-edge',
  warn: 'bg-butter text-butter-ink border border-butter-edge',
  danger: 'bg-rose text-rose-ink border border-rose-edge',
  neutral: 'bg-stone text-stone-ink border border-stone-edge',
  info: 'bg-sky text-sky-ink border border-sky-edge',
};

// The status dot that goes with a tone.
export const DOT_TONES: Record<SemanticTone, string> = {
  ok: 'bg-mint-ink',
  warn: 'bg-butter-ink',
  danger: 'bg-rose-ink',
  neutral: 'bg-ink-faint',
  info: 'bg-sky-ink',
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
