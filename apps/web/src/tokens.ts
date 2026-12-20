/**
 * Typed design tokens for Recharts and status tones.
 * Mirrors apps/web/src/theme.css so chart/UI code never hardcodes hex values.
 */

// The accent draws the balance; everything else is grey except the zero line, the one figure that is bad news.
export const CHART_COLORS = {
  balance: '#3859f9',
  // The balance if the supplier agrees to the N01 deferral: --color-matcha-600.
  deferral: '#078a52',
  buffer: '#9f9b93',
  zero: '#b21a3f',
  deficitFill: 'rgba(178, 26, 63, 0.06)',
  grid: '#e8e4dc',
  axisText: '#6e6a63',
} as const;

export type SemanticTone = 'ok' | 'warn' | 'danger' | 'neutral' | 'info';

// A pale fruit fill with a readable ink: the Badge primitive and short notices, never whole cards.
export const BADGE_TONES: Record<SemanticTone, string> = {
  ok: 'bg-mint text-mint-ink',
  warn: 'bg-butter text-butter-ink',
  danger: 'bg-rose text-rose-ink',
  neutral: 'bg-sand text-ink-soft',
  info: 'bg-sky text-sky-ink',
};

// The status dot that goes with a tone.
export const DOT_TONES: Record<SemanticTone, string> = {
  ok: 'bg-mint-ink',
  warn: 'bg-butter-ink',
  danger: 'bg-rose-ink',
  neutral: 'bg-ink-faint',
  info: 'bg-sky-ink',
};

// One colour per kind of conclusion: green to finance, blue when no capital is needed, yellow when it comes with
// conditions or only part of the need, rose when the engine advises against borrowing.
export const OUTCOME_TONES: Record<string, SemanticTone> = {
  khong_can_von: 'info',
  khong_nen_vay_thieu_hut_co_cau: 'danger',
  xu_ly_truoc_khi_vay: 'warn',
  khong_nen_vay_khong_nguon_tra_no: 'danger',
  tai_tro_thieu_hut: 'ok',
  tai_tro_mot_phan_va_von_chu: 'warn',
  chua_du_nguon_tin_dung: 'warn',
};

export const OPINION_TONES: Record<string, SemanticTone> = {
  dong_y: 'ok',
  luu_y: 'warn',
  khong_dong_y: 'danger',
};

// Workflow states in the order the RM should look at them: the ones waiting on the RM first, finished ones last.
export const STATE_ORDER = [
  'cho_duyet',
  'da_duyet',
  'da_soan',
  'da_tinh',
  'da_dong_y',
  'moi_tao',
  'da_gui',
  'da_dong',
  'da_thu_hoi',
] as const;

// A distinct dot per workflow state (tokens.css --color-state-*), for places that show the state by colour alone.
export const STATE_DOTS: Record<string, string> = {
  moi_tao: 'bg-state-new',
  da_dong_y: 'bg-state-consented',
  da_tinh: 'bg-state-computed',
  da_soan: 'bg-state-drafted',
  cho_duyet: 'bg-state-review',
  da_duyet: 'bg-state-approved',
  da_gui: 'bg-state-sent',
  da_dong: 'bg-state-closed',
  da_thu_hoi: 'bg-state-withdrawn',
};

export const STATE_TONES: Record<string, SemanticTone> = {
  moi_tao: 'neutral',
  da_dong_y: 'neutral',
  da_tinh: 'neutral',
  da_soan: 'neutral',
  cho_duyet: 'warn',
  da_duyet: 'warn', // approved, and still waiting on the RM to send it
  da_gui: 'ok',
  da_dong: 'neutral',
  da_thu_hoi: 'danger', // the customer withdrew consent: nothing of the case is readable
};
