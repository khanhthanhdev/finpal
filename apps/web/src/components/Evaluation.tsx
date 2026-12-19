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
  formatAmount,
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
import { Badge, badgeClass } from '../ui/Badge';
import { Card } from '../ui/Card';
import { cx } from '../ui/cx';

// The engine's tables as the API returns them. Nothing here computes or reorders a figure.

const EYEBROW = 'eyebrow';
// An evidence id as a small mono chip; it is visibly clickable, so it takes no underline.
const EV_CHIP = `no-underline hover:bg-sand-strong ${badgeClass({ mono: true, size: 'sm' })}`;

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
    <div className="space-y-3 text-caption">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-ink-muted">Rủi ro</span>
        {offer.risk_flags.length === 0 ? (
          <Badge size="sm" tone="ok" dot>
            Không có cờ rủi ro
          </Badge>
        ) : (
          offer.risk_flags.map((flag) => (
            <Ev key={flag} id={offer.evidence.P10} className="no-underline">
              <Badge size="sm" tone={RISK_FLAG_TONES[flag] ?? 'neutral'} dot className="hover:bg-sand-strong">
                {RISK_FLAG_LABELS[flag] ?? flag}
              </Badge>
            </Ev>
          ))
        )}
      </div>
      <details>
        <summary className="flex cursor-pointer items-center gap-1.5 text-ink-muted hover:text-ink">
          <span>Giấy tờ cần có</span>
          <span className="text-ink-muted">{offer.documents.length}</span>
          {missing > 0 && (
            <Badge size="sm" tone="warn">
              thiếu {missing}
            </Badge>
          )}
          <Ev id={offer.evidence.P09} className={`ml-auto ${EV_CHIP}`}>
            P09 ↗
          </Ev>
        </summary>
        <ul className="mt-2.5 grid gap-x-4 gap-y-1.5 rounded-control bg-paper-sunken px-3.5 py-3 @xl:grid-cols-2">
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
    <Card padding="lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow flex items-center gap-2">
          <span className={`dot ${DOT_TONES[tone]}`} />
          Kết luận của engine
        </p>
        <Ev id={decision.evidence_id} className={EV_CHIP}>
          {decision.rule_id} ↗
        </Ev>
      </div>
      <h2 className="mt-4 text-display-md sm:text-display-lg">
        {OUTCOME_LABELS[decision.outcome] ?? decision.outcome}
      </h2>
      {chosen && (
        // The same hairline stat row as each offer card, read in the same order: what, how much, at what cost,
        // and how it is repaid.
        <div className="@container mt-8">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-line border-t pt-5 @xl:grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,0.9fr)] @xl:gap-x-0 @xl:divide-x @xl:divide-line">
            <Stat label="Phương án đề xuất" value={chosen.product_name} wrap>
              <span className="font-mono">{chosen.product_id}</span>
              {!chosen.is_vpbank && <> · {chosen.provider}</>}
            </Stat>
            <Stat
              label="Số tiền (đ)"
              value={
                <Ev id={chosen.evidence.P01} className={FIGURE_LINK}>
                  {formatAmount(chosen.amount)}
                </Ev>
              }
            >
              phủ {formatPct(chosen.coverage)} nhu cầu
            </Stat>
            <Stat
              label="Chi phí (đ)"
              value={
                <Ev id={chosen.evidence.P04} className={FIGURE_LINK}>
                  {formatAmount(chosen.cost)}
                </Ev>
              }
            >
              ước tính · lãi {formatPct(chosen.rate)}/năm
            </Stat>
            {chosen.repayment_source ? (
              <Stat label="Trả nợ dự kiến" value={formatDate(chosen.repayment_source.date)} wrap>
                {SOURCE_LABELS[chosen.repayment_source.kind] ?? chosen.repayment_source.kind}
                {chosen.repayment_source.document_id && ` ${chosen.repayment_source.document_id}`}
                {chosen.repayment_source.week && `, tuần ${chosen.repayment_source.week}`}
              </Stat>
            ) : (
              <Stat label="Trả nợ dự kiến" value={<span className="text-rose-ink">Chưa có</span>}>
                chưa có nguồn trả nợ
              </Stat>
            )}
          </dl>
        </div>
      )}
    </Card>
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
            <p className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
              Engine không đề xuất phương án vay nào ở hồ sơ này. Các phương án dưới chỉ để RM đối chiếu.
            </p>
          )}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-display-sm">So sánh phương án</h2>
              <p className="mt-1 text-caption text-ink-muted">
                Engine xếp theo lớp; trong cùng lớp, phủ nhiều hơn rồi rẻ hơn đứng trước.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3].map((tier) => (
                <Badge key={tier} size="sm" tone={TIER_TONES[tier]} dot>
                  Lớp {tier} · {TIER_LABELS[tier]}
                </Badge>
              ))}
            </div>
          </div>
          <OfferCards offers={offers} />
          <p className="text-caption leading-relaxed text-ink-muted">
            Lãi, phí và ngày giải ngân là số minh họa của bộ dữ liệu. Danh sách giấy tờ theo loại nguồn tài trợ là giả
            định của nhóm; ✓ có sẵn, ✗ còn thiếu, ? dữ liệu không theo dõi.
          </p>
        </>
      )}
      {vpbank_alternative && <VpbankCard alt={vpbank_alternative} />}
      {blocked.length > 0 && <BlockedProducts products={blocked} />}
    </div>
  );
}

const TIER_TONES: Record<number, SemanticTone> = { 1: 'ok', 2: 'warn', 3: 'danger' };

// One card per offer in the engine's order. A row of four figure tiles makes the offers comparable at a glance
// as the eye moves down the list; the chosen one carries the brand ring.
function OfferCards({ offers }: { offers: OfferView[] }) {
  return (
    <ol className="@container space-y-3">
      {offers.map((o) => (
        <li key={o.product_id}>
          <OfferCard offer={o} />
        </li>
      ))}
    </ol>
  );
}

// A figure that opens its evidence: no dotted underline inside the cards, it turns blueberry on hover instead.
const FIGURE_LINK = 'no-underline text-left hover:text-brand';

/** One figure in a stat row: a plain label, the figure, and a line of context under it. No box of its own:
 * hairlines between the stats keep the row one surface. */
function Stat({
  label,
  value,
  children,
  wrap = false,
}: {
  label: string;
  value: ReactNode;
  children?: ReactNode;
  /** A name rather than a figure, which may take two lines. */
  wrap?: boolean;
}) {
  return (
    <div className="min-w-0 @xl:px-4 @xl:first:pl-0 @xl:last:pr-0">
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd className={cx('mt-1 text-title text-ink tabular-nums', !wrap && 'whitespace-nowrap')}>{value}</dd>
      {children && <dd className="mt-1.5 text-caption text-ink-muted">{children}</dd>}
    </div>
  );
}

const STAT_ROW = 'grid grid-cols-2 gap-x-4 gap-y-5 @xl:grid-cols-4 @xl:gap-x-0 @xl:divide-x @xl:divide-line';

function OfferCard({ offer: o }: { offer: OfferView }) {
  // The bar draws the engine's coverage ratio; it caps at a full bar and computes nothing new.
  const covered = Math.min(1, Math.max(0, Number(o.coverage)));
  return (
    <article
      className={cx(
        'rounded-tile bg-paper tabular-nums',
        o.chosen ? 'shadow-raised ring-2 ring-brand' : 'ring-1 ring-line',
        o.excluded_by && 'opacity-70',
      )}
    >
      <header className="flex items-start gap-4 px-tile pt-5 pb-4">
        <span
          className={cx('w-6 shrink-0 text-display-sm', o.chosen ? 'text-brand' : 'text-ink-faint')}
          title="Thứ hạng do engine xếp"
        >
          {o.rank ?? '–'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-title text-ink">{o.product_name}</span>
            {o.chosen && (
              <Badge size="sm" tone="info" dot>
                Đề xuất
              </Badge>
            )}
            {o.is_vpbank && <Badge size="sm">VPBank</Badge>}
          </p>
          <p className="mt-0.5 text-caption text-ink-muted">
            <span className="font-mono">{o.product_id}</span>
            {!o.is_vpbank && <> · {o.provider}</>}
          </p>
        </div>
        <Ev id={o.evidence.P06} className="no-underline shrink-0">
          <Badge size="sm" tone={TIER_TONES[o.tier] ?? 'neutral'} dot title={TIER_LABELS[o.tier]}>
            Lớp {o.tier}
          </Badge>
        </Ev>
      </header>

      {o.excluded_by && (
        <Ev
          id={o.evidence[o.excluded_by]}
          className={`no-underline mx-tile mb-4 block rounded-control px-3.5 py-2.5 text-left text-caption ${BADGE_TONES.danger}`}
        >
          Loại khỏi xếp hạng: {ruleText(o.excluded_by)} ↗
        </Ev>
      )}

      {/* The order an RM reads an offer in: how much, at what cost, when the money lands, for how long. */}
      <dl className={`${STAT_ROW} border-line border-y px-tile py-4`}>
        <Stat
          label="Số tiền (đ)"
          value={
            <Ev id={o.evidence.P01} className={FIGURE_LINK}>
              {formatAmount(o.amount)}
            </Ev>
          }
        >
          <span className="flex items-center gap-2">
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-sand" aria-hidden="true">
              <span
                className={cx('block h-full rounded-full', covered >= 1 ? 'bg-mint-ink' : 'bg-butter-ink')}
                style={{ width: `${covered * 100}%` }}
              />
            </span>
            <span className={covered >= 1 ? 'text-mint-ink' : 'text-butter-ink'}>{formatPct(o.coverage)}</span>
          </span>
        </Stat>
        <Stat
          label="Chi phí (đ)"
          value={
            <Ev id={o.evidence.P04} className={FIGURE_LINK}>
              {formatAmount(o.cost)}
            </Ev>
          }
        >
          <Ev id={o.evidence.P03} className={FIGURE_LINK}>
            lãi {formatPct(o.rate)}/năm
          </Ev>
          <span className="block">phí {formatPct(o.fee_pct)}</span>
        </Stat>
        <Stat label="Tiền về" value={formatDate(o.disbursement_date)}>
          sau {o.disbursement_days} ngày
          <Ev
            id={o.evidence.P05}
            className={cx(FIGURE_LINK, 'flex items-center gap-1.5', o.on_time ? 'text-mint-ink' : 'text-rose-ink')}
          >
            <span className={`dot ${o.on_time ? 'bg-mint-ink' : 'bg-rose-ink'}`} />
            {o.on_time ? 'Kịp hạn chi' : 'Trễ hạn chi'}
          </Ev>
        </Stat>
        <Stat
          label="Dùng vốn"
          value={
            <Ev id={o.evidence.P02} className={FIGURE_LINK}>
              {o.days_of_use} ngày
            </Ev>
          }
        >
          tối đa {o.max_tenor_days} ngày
        </Stat>
      </dl>

      <div className="space-y-3 px-tile pt-4 pb-5">
        <p className="text-caption text-ink-muted">
          Bảo đảm <span className="text-ink">{COLLATERAL_LABELS[o.collateral] ?? o.collateral}</span>
          <span className="mx-2 text-ink-faint">·</span>
          Trả nợ từ{' '}
          {o.repayment_source ? (
            <span className="text-ink">{sourceText(o.repayment_source)}</span>
          ) : (
            <span className="text-rose-ink">chưa có nguồn trả nợ</span>
          )}
        </p>
        <OfferRisksAndDocuments offer={o} />
      </div>
    </article>
  );
}

function VpbankCard({ alt }: { alt: VpbankAlternative }) {
  const blocking = alt.blocking_rules ?? [];
  const gap = alt.cost_gap ?? 0;
  return (
    <div className="@container rounded-tile bg-paper-sunken px-tile py-5 text-sm tabular-nums">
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
          <p className="mt-1.5 font-mono font-medium">{alt.product_id}</p>
          {/* The engine's three figures for the alternative, each opening V01, in the offers' stat row. */}
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 border-line border-y py-4 @xl:grid-cols-3 @xl:gap-x-0 @xl:divide-x @xl:divide-line">
            {alt.amount != null && (
              <Stat
                label="Số tiền (đ)"
                value={
                  <Ev id={alt.evidence_id} className={FIGURE_LINK}>
                    {formatAmount(alt.amount)}
                  </Ev>
                }
              />
            )}
            {alt.cost != null && (
              <Stat
                label="Chi phí (đ)"
                value={
                  <Ev id={alt.evidence_id} className={FIGURE_LINK}>
                    {formatAmount(alt.cost)}
                  </Ev>
                }
              />
            )}
            {alt.cost_gap != null && (
              <Stat
                label="So với phương án đề xuất (đ)"
                value={
                  <Ev
                    id={alt.evidence_id}
                    className={cx(FIGURE_LINK, gap > 0 ? 'text-rose-ink' : gap < 0 ? 'text-mint-ink' : 'text-ink')}
                  >
                    {gap > 0 ? `+${formatAmount(gap)}` : gap < 0 ? `−${formatAmount(-gap)}` : 'Bằng nhau'}
                  </Ev>
                }
              >
                {gap > 0 ? 'đắt hơn' : gap < 0 ? 'rẻ hơn' : 'cùng chi phí'}
              </Stat>
            )}
          </dl>
          {alt.tier != null && alt.chosen_tier != null && (
            <p className="mt-3 text-caption text-ink-muted">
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
                  <Badge size="sm" tone="danger">
                    {ruleText(rule)}
                  </Badge>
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
            <Ev id={a.evidence_id} className={EV_CHIP}>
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
                  <dd className="mt-1 text-sm text-ink">
                    {a.from_date && a.to_date ? (
                      <>
                        <span className="text-ink-muted">{formatDate(a.from_date)}</span> →{' '}
                        <span className="fig">{formatDate(a.to_date)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className={EYEBROW}>Chi phí · Nhu cầu sau</dt>
                  <dd className="mt-1 text-sm text-ink-soft">
                    {a.cost != null ? (
                      <span className="font-medium text-ink">{formatVnd(a.cost)}</span>
                    ) : (
                      'Chưa có dữ liệu'
                    )}
                    {a.need_after != null && (
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        Còn lại <span className="fig">{formatVnd(a.need_after)}</span>
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 text-xs text-ink-muted">
                Chỉ có hiệu lực khi đối tác đồng ý. Kết luận của engine vẫn tính trên dự báo gốc.
              </p>
            </>
          ) : (
            <p className="mt-2 text-ink-soft">
              Mỗi tháng chi vượt thu <span className="fig">{formatVnd(a.amount)}</span>.
            </p>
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
