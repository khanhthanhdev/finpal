/**
 * Typed design tokens for Recharts and status tones.
 * Mirrors apps/web/src/theme.css so chart/UI code never hardcodes hex values.
 */

// The accent draws the balance; everything else is grey except the zero line, the one figure that is bad news.
export const CHART_COLORS = {
  balance: '#0053b5',
  // The balance if the supplier agrees to the N01 deferral: --color-matcha-600.
  deferral: '#078a52',
  buffer: '#9f9b93',
  zero: '#b21a3f',
  deficitFill: 'rgba(178, 26, 63, 0.06)',
  grid: '#e8e4dc',
  axisText: '#6e6a63',
} as const;

export type SemanticTone = 'ok' | 'warn' | 'danger' | 'neutral' | 'info' | 'draft';

// A pale fruit fill with a readable ink: the Badge primitive and short notices, never whole cards.
export const BADGE_TONES: Record<SemanticTone, string> = {
  ok: 'bg-mint text-mint-ink',
  warn: 'bg-butter text-butter-ink',
  danger: 'bg-rose text-rose-ink',
  neutral: 'bg-sand text-ink-soft',
  info: 'bg-sky text-sky-ink',
  draft: 'bg-plum text-plum-ink',
};

// The status dot that goes with a tone.
export const DOT_TONES: Record<SemanticTone, string> = {
  ok: 'bg-mint-ink',
  warn: 'bg-butter-ink',
  danger: 'bg-rose-ink',
  neutral: 'bg-ink-faint',
  info: 'bg-sky-ink',
  draft: 'bg-plum-ink',
};

// A conclusion takes a colour only when it holds the case back: amber when it comes with conditions or only part
// of the need, rose when the engine advises against borrowing; a plain recommendation stays neutral.
export const OUTCOME_TONES: Record<string, SemanticTone> = {
  khong_can_von: 'neutral',
  khong_nen_vay_thieu_hut_co_cau: 'danger',
  xu_ly_truoc_khi_vay: 'warn',
  khong_nen_vay_khong_nguon_tra_no: 'danger',
  tai_tro_thieu_hut: 'neutral',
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

// A workflow state's colour says where the case stands: amber waits for approval, blue is approved and waits to
// be sent, green has reached the customer, violet is being prepared, rose was withdrawn, grey is new or closed.
export const STATE_TONES: Record<string, SemanticTone> = {
  moi_tao: 'neutral',
  da_dong_y: 'draft',
  da_tinh: 'draft',
  da_soan: 'draft',
  cho_duyet: 'warn',
  da_duyet: 'info',
  da_gui: 'ok',
  da_dong: 'neutral',
  da_thu_hoi: 'danger', // the customer withdrew consent: nothing of the case is readable
};

// Red once the processing deadline is here or gone, amber while it is close.
export const URGENCY_TONES: Record<string, SemanticTone> = {
  qua_han: 'danger',
  hom_nay: 'danger',
  gan_han: 'warn',
  binh_thuong: 'neutral',
};

export const STATE_DOTS: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_TONES).map(([state, tone]) => [state, DOT_TONES[tone]]),
);
