import { LOCALE, tr } from './lang';
import { terms } from './terms';

const vnd = new Intl.NumberFormat(LOCALE);

// The figure alone, for layouts that set the ₫ sign apart: 3044578000 -> "3.044.578.000".
export const formatAmount = (value: number) => vnd.format(value);

export const formatVnd = (value: number) => `${formatAmount(value)} ₫`;

// Short axis labels: 1.250.000.000 -> "1,3 tỷ", 85.000.000 -> "85 tr".
export function shortVnd(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} ${tr('tỷ', 'bn')}`;
  if (abs >= 1e6) return `${Math.round(value / 1e6).toLocaleString(LOCALE)} ${tr('tr', 'm')}`;
  return vnd.format(value);
}

// A ratio the API sends as a decimal string: "0.1036" -> "10,36%".
export const formatPct = (ratio: string) =>
  `${(Number(ratio) * 100).toLocaleString(LOCALE, { maximumFractionDigits: 2 })}%`;

// "2027-04-28" -> "28/04/2027".
export const formatDate = (iso: string) => iso.split('-').reverse().join('/');

// A logged ISO timestamp in local time: "17/12/2026 14:05".
export function formatDateTime(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${date} ${d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`;
}

// The appraiser's stances, in the order the form offers them (engine.workflow.OPINION_STANCES).
export const OPINION_LABELS: Record<string, string> = terms.y_kien_tham_dinh;

export const OUTCOME_LABELS: Record<string, string> = terms.ket_luan;

// What each rule checks, shown next to its id where a product is blocked or dropped.
export const RULE_LABELS: Record<string, string> = terms.luat_san_pham;

export const TIER_LABELS: Record<number, string> = terms.lop_xep_hang;

export const COLLATERAL_LABELS: Record<string, string> = terms.tai_san_bao_dam;

export const SOURCE_LABELS: Record<string, string> = terms.nguon_tra_no;

export const STATE_LABELS: Record<string, string> = terms.trang_thai_ho_so;

// The same states as the customer reads them.
export const CUSTOMER_STATE_LABELS: Record<string, string> = terms.trang_thai_ho_so_cho_khach_hang;

// engine.workflow.CONSENT_CHANNELS: how the customer gave the RM consent outside the system.
export const CHANNEL_LABELS: Record<string, string> = terms.kenh_dong_y;

// AdvisoryCase.tasks: what a case waits on, by kind.
export const TASK_LABELS: Record<string, string> = terms.viec_can_lam;

export const TASK_STATUS_LABELS: Record<string, string> = terms.trang_thai_viec;

// AdvisoryCase.documents: a checklist document's status.
export const DOCUMENT_STATUS_LABELS: Record<string, string> = terms.trang_thai_giay_to;
export const CUSTOMER_DOCUMENT_STATUS_LABELS: Record<string, string> = terms.trang_thai_giay_to_cho_khach_hang;

// What a verification or a document event is about, by the code the log records.
export const ITEM_LABELS: Record<string, string> = {
  ...terms.ten_giay_to,
  nguon_tra_no: tr('Nguồn trả nợ', 'Repayment source'),
  han_muc_hien_huu: tr('Hạn mức hiện hữu', 'Existing credit limit'),
};

// The N rules' actions.
export const ACTION_LABELS: Record<string, string> = terms.bien_phap_khong_vay;

// engine.workflow.NEED_PURPOSES: what the customer says the money is for (BR-39).
export const NEED_PURPOSE_LABELS: Record<string, string> = terms.muc_dich_vay;

// engine.actions.SKIP_REASONS: why an N rule found no action.
export const SKIP_REASON_LABELS: Record<string, string> = terms.ly_do_khong_co_bien_phap;

// H03 (DR-08): a counterparty's answer, and the main plan it leads to.
export const PARTNER_RESPONSE_LABELS: Record<string, string> = terms.phan_hoi_doi_tac;
export const PLAN_LABELS: Record<string, string> = terms.ke_hoach_chinh;

// H01 timings (Decision Rules DR-12, DR-13).
export const TIMING_LABELS: Record<string, string> = terms.kha_nang_kip_han;

// H02 intake levels (DR-01, DR-02, DR-05).
export const LEVEL_LABELS: Record<number, string> = terms.buoc_tiep_nhan;

// The case's advisory scope (Problem.md): a neutral market comparison, or VPBank's products only.
export const SCOPE_LABELS: Record<string, string> = terms.pham_vi_tu_van;

// Who wrote each automatic audit entry, by the actor id the log records.
export const AUTO_ACTOR_LABELS: Record<string, string> = terms.tac_nhan_tu_dong;

export const ROLE_LABELS: Record<string, string> = terms.vai_tro;

// How close a case's processing deadline is to today, as the queue API reads it.
export const URGENCY_LABELS: Record<string, string> = terms.muc_do_gap;
