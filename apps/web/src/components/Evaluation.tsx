import type {
  ActionView,
  DocumentView,
  EvaluationView,
  OfferView,
  ProductView,
  RepaymentSource,
  VpbankAlternative,
} from '@h4b/api-client';
import type { ReactNode } from 'react';
import {
  COLLATERAL_LABELS,
  formatDate,
  formatPct,
  formatVnd,
  OUTCOME_LABELS,
  RULE_LABELS,
  SOURCE_LABELS,
  TIER_LABELS,
} from '../format';
import { useUi } from '../store';
import { BADGE_TONES, DOT_TONES, OUTCOME_TONES, type SemanticTone } from '../tokens';

// The engine's tables as the API returns them. Nothing here computes or reorders a figure.

const EYEBROW = 'eyebrow';

/** A figure or rule id that opens the evidence record behind it. */
function Ev({ id, children, className = '' }: { id: string | undefined; children: ReactNode; className?: string }) {
  const open = useUi((s) => s.openEvidence);
  if (!id) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      title={id}
      onClick={() => open(id)}
      // A chip passes no-underline: it is already visibly clickable, and a second line under it is noise.
      className={
        className.includes('no-underline')
          ? className
          : `underline decoration-ink-faint decoration-dotted underline-offset-4 hover:decoration-ink ${className}`
      }
    >
      {children}
    </button>
  );
}

function Badge({ tone, children }: { tone: SemanticTone; children: ReactNode }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

const sourceText = (s: RepaymentSource) =>
  `${SOURCE_LABELS[s.kind] ?? s.kind}${s.document_id ? ` ${s.document_id}` : ''}${s.week ? `, tuần ${s.week}` : ''} · ${formatDate(s.date)}`;

const ruleText = (rule: string) => `${rule} ${RULE_LABELS[rule] ?? ''}`.trim();

// P10 flags as the engine names them.
const RISK_FLAG_LABELS: Record<string, string> = {
  khong_chung_tu_tra_no: 'Không chứng từ trả nợ',
  phu_mot_phan: 'Chỉ phủ một phần nhu cầu',
  tre_han_chi: 'Tiền về sau hạn chi',
  vuot_ky_han: 'Dùng vốn vượt kỳ hạn tối đa',
  can_tsbd: 'Cần tài sản bảo đảm',
  lai_suat_minh_hoa: 'Lãi suất minh họa',
};
const RISK_FLAG_TONES: Record<string, SemanticTone> = {
  khong_chung_tu_tra_no: 'neutral',
  phu_mot_phan: 'neutral',
  tre_han_chi: 'danger',
  vuot_ky_han: 'danger',
  can_tsbd: 'neutral',
  lai_suat_minh_hoa: 'neutral',
};

// P09: true available, false missing, null the data package does not track it.
function documentStatus(available: boolean | null): { mark: string; label: string; className: string } {
  if (available === true) return { mark: '✓', label: 'Có sẵn', className: 'text-mint-ink' };
  if (available === false) return { mark: '✗', label: 'Còn thiếu', className: 'text-butter-ink' };
  return { mark: '?', label: 'Cần khách hàng bổ sung, dữ liệu không theo dõi', className: 'text-ink-faint' };
}

function OfferRisksAndDocuments({ offer }: { offer: OfferView }) {
  const missing = offer.documents.filter((d) => d.available === false).length;
  return (
    <div className="space-y-1.5 text-xs">
      <p className="flex flex-wrap items-center gap-1.5">
        <span className={`mr-0.5 ${EYEBROW}`}>Rủi ro</span>
        {offer.risk_flags.length === 0 ? (
          <span className="text-ink-muted">Không có cờ rủi ro</span>
        ) : (
          offer.risk_flags.map((flag) => (
            <Ev
              key={flag}
              id={offer.evidence.P10}
              className="no-underline inline-flex items-center gap-1.5 text-ink-soft hover:text-ink"
            >
              <span className={`dot ${DOT_TONES[RISK_FLAG_TONES[flag] ?? 'neutral']}`} />
              {RISK_FLAG_LABELS[flag] ?? flag}
            </Ev>
          ))
        )}
      </p>
      <details>
        <summary className="cursor-pointer text-ink-soft">
          <Ev id={offer.evidence.P09}>Giấy tờ ({offer.documents.length})</Ev>
          {missing > 0 && <span className="text-butter-ink"> · thiếu {missing}</span>}
        </summary>
        <ul className="mt-1.5 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {offer.documents.map((d) => {
            const s = documentStatus(d.available);
            return (
              <li key={d.code} className="flex gap-1.5" title={s.label}>
                <span className={`w-3 shrink-0 font-semibold ${s.className}`}>{s.mark}</span>
                <span className={d.available === false ? 'text-butter-ink' : 'text-ink-soft'}>{d.name}</span>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

export function VerdictBar({ evaluation }: { evaluation: EvaluationView }) {
  const { decision, offers } = evaluation;
  const chosen = offers.find((o) => o.chosen);
  const tone = OUTCOME_TONES[decision.outcome] ?? 'neutral';
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-medium text-ink-muted">
          <span className={`dot ${DOT_TONES[tone]}`} />
          Kết luận của engine
        </p>
        <Ev id={decision.evidence_id} className="chip font-mono text-[11px] no-underline hover:bg-sand-strong">
          {decision.rule_id} ↗
        </Ev>
      </div>
      <h2 className="display mt-2 text-xl leading-snug sm:text-2xl">
        {OUTCOME_LABELS[decision.outcome] ?? decision.outcome}
      </h2>
      {chosen && (
        <div className="mt-5 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-3">
          <div className="min-w-0">
            <p className={EYEBROW}>Phương án đề xuất</p>
            <p className="mt-1 font-medium text-ink">
              <span className="font-mono text-xs">{chosen.product_id}</span> · {chosen.product_name}
            </p>
            <p className="text-xs text-ink-muted">{chosen.provider}</p>
          </div>
          <div className="min-w-0 tabular-nums">
            <p className={EYEBROW}>Số tiền · Chi phí ước tính</p>
            <p className="mt-1 font-medium text-ink">{formatVnd(chosen.amount)}</p>
            <p className="text-xs text-ink-muted">Chi phí ước tính {formatVnd(chosen.cost)}</p>
          </div>
          <div className="min-w-0">
            <p className={EYEBROW}>Nguồn trả nợ</p>
            <p className="mt-1 text-ink-soft">
              {chosen.repayment_source ? sourceText(chosen.repayment_source) : 'Chưa có nguồn trả nợ'}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

export function OfferComparison({ evaluation }: { evaluation: EvaluationView }) {
  const { decision, offers, products, vpbank_alternative } = evaluation;
  const blocked = products.filter((p) => !p.eligible);
  return (
    <div className="space-y-5">
      {offers.length === 0 ? (
        <p className="text-sm text-ink-muted">Engine không định giá phương án vay nào cho hồ sơ này.</p>
      ) : (
        <>
          {!decision.product_id && (
            <p className={`rounded-xl p-3 text-sm ${BADGE_TONES.warn}`}>
              Engine không đề xuất phương án vay nào ở hồ sơ này. Bảng dưới chỉ để RM đối chiếu.
            </p>
          )}
          <OfferTable offers={offers} />
          <p className="text-xs leading-relaxed text-ink-muted">
            Thứ tự do engine xếp: lớp 1 {TIER_LABELS[1]}, lớp 2 {TIER_LABELS[2]}, lớp 3 {TIER_LABELS[3]}; trong cùng
            lớp, phương án phủ nhiều hơn rồi tổng chi phí thấp hơn đứng trước. Lãi, phí và ngày giải ngân là số minh họa
            của bộ dữ liệu. Danh sách giấy tờ theo loại nguồn tài trợ là giả định của nhóm; ✓ có sẵn, ✗ còn thiếu, ? dữ
            liệu không theo dõi.
          </p>
        </>
      )}
      {vpbank_alternative && <VpbankCard alt={vpbank_alternative} />}
      {blocked.length > 0 && <BlockedProducts products={blocked} />}
    </div>
  );
}

function OfferTable({ offers }: { offers: OfferView[] }) {
  const th = `px-3 py-2.5 align-bottom ${EYEBROW}`;
  return (
    // Edge to edge in the tab card, so the rows' dividers are the only lines: no frame inside the frame.
    <div className="-mx-5 overflow-x-auto border-b border-line sm:-mx-6">
      <table className="w-full text-[13px] tabular-nums [&_td:first-child]:pl-5 sm:[&_td:first-child]:pl-6 [&_th:first-child]:pl-5 sm:[&_th:first-child]:pl-6 [&_td:last-child]:pr-5 sm:[&_td:last-child]:pr-6 [&_th:last-child]:pr-5 sm:[&_th:last-child]:pr-6">
        <thead className="border-b border-line text-left">
          <tr>
            <th className={th}>#</th>
            <th className={th}>Sản phẩm</th>
            <th className={`${th} text-right`}>Số tiền</th>
            <th className={`${th} text-right`}>Tổng chi phí</th>
            <th className={th}>Tiền về · Dùng vốn</th>
            <th className={th}>Bảo đảm · Nguồn trả nợ</th>
          </tr>
        </thead>
        {offers.map((o) => (
          <tbody
            key={o.product_id}
            className={`border-t border-line first:border-t-0 ${o.chosen ? 'bg-sky/50' : ''} ${o.excluded_by ? 'text-ink-faint' : ''}`}
          >
            <tr className="align-top">
              <td className="px-3 pt-3 pb-1.5">
                <p className="font-semibold text-ink">{o.rank ?? '–'}</p>
                <Ev id={o.evidence.P06} className="whitespace-nowrap text-xs text-ink-muted">
                  <span title={TIER_LABELS[o.tier]}>Lớp {o.tier}</span>
                </Ev>
              </td>
              <td className="min-w-36 px-3 pt-3 pb-1.5">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-medium">{o.product_id}</span>
                  {o.chosen && <Badge tone="info">Đề xuất</Badge>}
                  {o.is_vpbank && <Badge tone="neutral">VPBank</Badge>}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">{o.product_name}</p>
                {!o.is_vpbank && <p className="text-xs text-ink-muted">{o.provider}</p>}
                {o.excluded_by && (
                  <Ev id={o.evidence[o.excluded_by]} className="mt-1 inline-block text-left text-xs text-rose-ink">
                    Loại khỏi xếp hạng: {ruleText(o.excluded_by)}
                  </Ev>
                )}
              </td>
              <td className="px-3 pt-3 pb-1.5 text-right">
                <Ev id={o.evidence.P01} className="whitespace-nowrap font-medium">
                  {formatVnd(o.amount)}
                </Ev>
                <p className="text-xs text-ink-muted">phủ {formatPct(o.coverage)} nhu cầu</p>
              </td>
              <td className="px-3 pt-3 pb-1.5 text-right">
                <Ev id={o.evidence.P04} className="whitespace-nowrap font-medium">
                  {formatVnd(o.cost)}
                </Ev>
                <p className="text-xs text-ink-muted">
                  <Ev id={o.evidence.P03} className="whitespace-nowrap">
                    lãi {formatPct(o.rate)}/năm
                  </Ev>
                </p>
                <p className="whitespace-nowrap text-xs text-ink-muted">phí {formatPct(o.fee_pct)}</p>
              </td>
              <td className="px-3 pt-3 pb-1.5">
                <p className="whitespace-nowrap">{formatDate(o.disbursement_date)}</p>
                <p className="whitespace-nowrap text-xs text-ink-muted">sau {o.disbursement_days} ngày</p>
                <Ev id={o.evidence.P05} className="mt-1 inline-block no-underline">
                  <Badge tone={o.on_time ? 'neutral' : 'danger'}>{o.on_time ? 'Kịp hạn chi' : 'Trễ hạn chi'}</Badge>
                </Ev>
                <p className="mt-1.5 whitespace-nowrap text-xs">
                  dùng{' '}
                  <Ev id={o.evidence.P02} className="whitespace-nowrap">
                    {o.days_of_use} ngày
                  </Ev>
                </p>
                <p className="whitespace-nowrap text-xs text-ink-muted">tối đa {o.max_tenor_days}</p>
              </td>
              <td className="min-w-32 px-3 pt-3 pb-1.5">
                <p>{COLLATERAL_LABELS[o.collateral] ?? o.collateral}</p>
                <p className="mt-1 text-xs text-ink-muted">
                  {o.repayment_source ? (
                    sourceText(o.repayment_source)
                  ) : (
                    <span className="text-rose-ink">Chưa có nguồn trả nợ</span>
                  )}
                </p>
              </td>
            </tr>
            <tr>
              <td />
              <td colSpan={5} className="px-3 pt-1 pb-3">
                <OfferRisksAndDocuments offer={o} />
              </td>
            </tr>
          </tbody>
        ))}
      </table>
    </div>
  );
}

function VpbankCard({ alt }: { alt: VpbankAlternative }) {
  const blocking = alt.blocking_rules ?? [];
  const gap = alt.cost_gap ?? 0;
  return (
    <div className="border-t border-line pt-5 text-sm tabular-nums">
      <p className={EYEBROW}>
        Phương án VPBank gần nhất ·{' '}
        <Ev id={alt.evidence_id} className="font-mono">
          V01 ↗
        </Ev>
      </p>
      {blocking.length > 0 ? (
        <>
          <p className="mt-1.5">
            <span className="font-mono font-medium">{alt.product_id}</span> chưa dùng được vì{' '}
            {blocking.map(ruleText).join(', ')}.
          </p>
          {(alt.fix_hints ?? []).map((hint) => (
            <p key={hint} className="mt-1 text-ink-soft">
              Việc cần làm: {hint}
            </p>
          ))}
        </>
      ) : (
        <>
          <p className="mt-1.5">
            <span className="font-mono font-medium">{alt.product_id}</span>
            {alt.amount != null && <> · {formatVnd(alt.amount)}</>}
            {alt.cost != null && <> · chi phí {formatVnd(alt.cost)}</>}
            {alt.cost_gap != null &&
              (gap > 0
                ? `, đắt hơn phương án đề xuất ${formatVnd(gap)}`
                : gap < 0
                  ? `, rẻ hơn phương án đề xuất ${formatVnd(-gap)}`
                  : ', bằng chi phí phương án đề xuất')}
            .
          </p>
          {alt.tier != null && alt.chosen_tier != null && (
            <p className="mt-1 text-ink-soft">
              {alt.tier === alt.chosen_tier
                ? `Cùng lớp ${alt.tier} (${TIER_LABELS[alt.tier]}) với phương án đề xuất.`
                : `Xếp lớp ${alt.tier} (${TIER_LABELS[alt.tier]}); phương án đề xuất ở lớp ${alt.chosen_tier} (${TIER_LABELS[alt.chosen_tier]}).`}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function BlockedProducts({ products }: { products: ProductView[] }) {
  return (
    <details className="border-t border-line pt-5 text-xs">
      <summary className="cursor-pointer text-sm font-medium">Sản phẩm chưa đủ điều kiện ({products.length})</summary>
      <ul className="mt-3 divide-y divide-line">
        {products.map((p) => (
          <li key={p.product_id} className="py-2.5 first:pt-0 last:pb-0">
            <p>
              <span className="font-mono font-medium">{p.product_id}</span>{' '}
              <span className="text-ink-muted">
                {p.product_name} · {p.provider}
              </span>
            </p>
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              {p.failed_rules.map((rule) => (
                <Ev key={rule} id={p.evidence[rule]} className="no-underline">
                  <Badge tone="danger">{ruleText(rule)}</Badge>
                </Ev>
              ))}
            </p>
            {p.fix_hints.map((hint) => (
              <p key={hint} className="mt-1.5 text-ink-soft">
                Việc cần làm: {hint}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}

const ACTION_TITLES: Record<string, string> = {
  N01: 'Xin nhà cung cấp gia hạn hóa đơn',
  N02: 'Đề nghị người mua trả sớm hóa đơn',
  N03: 'Thu hẹp khoản chi vượt thu hằng tháng',
};

export function ActionList({ actions }: { actions: ActionView[] }) {
  if (actions.length === 0)
    return <p className="text-sm text-ink-muted">Engine không nêu hành động phi tín dụng nào cho hồ sơ này.</p>;
  return (
    <ul className="divide-y divide-line">
      {actions.map((a) => (
        <li key={a.rule_id} className="py-5 text-sm tabular-nums first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-ink">{ACTION_TITLES[a.rule_id] ?? a.rule_id}</p>
            <Ev id={a.evidence_id} className="chip font-mono text-[11px] no-underline hover:bg-sand-strong">
              {a.rule_id} ↗
            </Ev>
          </div>
          {a.document ? (
            <>
              <dl className="mt-3 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className={EYEBROW}>Chứng từ · Đối tác</dt>
                  <dd className="mt-1 text-sm text-ink">
                    <span className="font-mono text-xs">{a.document}</span>
                    {a.counterparty && <span className="block text-xs text-ink-muted">{a.counterparty}</span>}
                  </dd>
                </div>
                <div>
                  <dt className={EYEBROW}>Giá trị</dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{formatVnd(a.amount)}</dd>
                </div>
                <div>
                  <dt className={EYEBROW}>Điều chỉnh thời hạn</dt>
                  <dd className="mt-1 text-sm text-ink-soft">
                    {a.from_date && a.to_date ? `${formatDate(a.from_date)} → ${formatDate(a.to_date)}` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className={EYEBROW}>Chi phí · Nhu cầu sau</dt>
                  <dd className="mt-1 text-sm text-ink-soft">
                    {a.cost != null ? formatVnd(a.cost) : 'Chưa có dữ liệu'}
                    {a.need_after != null && (
                      <span className="block text-xs text-ink-muted">Còn lại {formatVnd(a.need_after)}</span>
                    )}
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 text-xs text-ink-muted">
                Chỉ có hiệu lực khi đối tác đồng ý. Kết luận của engine vẫn tính trên dự báo gốc.
              </p>
            </>
          ) : (
            <p className="mt-2 text-ink-soft">Mỗi tháng chi vượt thu {formatVnd(a.amount)}.</p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DocumentList({ documents }: { documents: DocumentView[] }) {
  const availableCount = documents.filter((d) => d.available).length;
  const missingCount = documents.length - availableCount;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink-soft">Tổng hợp hồ sơ pháp lý & tài chính ({documents.length})</span>
        <div className="flex items-center gap-2">
          <Badge tone="ok">Có sẵn {availableCount}</Badge>
          {missingCount > 0 && <Badge tone="warn">Còn thiếu {missingCount}</Badge>}
        </div>
      </div>
      <ul className="divide-y divide-line border-y border-line text-sm">
        {documents.map((d) => (
          <li key={d.code} className="flex items-center justify-between gap-4 py-2.5">
            <span className="text-ink-soft">{d.name}</span>
            <Badge tone={d.available ? 'ok' : 'warn'}>{d.available ? 'Có sẵn' : 'Còn thiếu'}</Badge>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-muted">
        Bộ dữ liệu chỉ có giấy tờ chung của hồ sơ; giấy tờ riêng theo từng sản phẩm không được cung cấp.
      </p>
    </div>
  );
}
