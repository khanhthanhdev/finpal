import type {
  ActionView,
  EvaluationView,
  OfferView,
  PlanView,
  ProductView,
  RepaymentSource,
  SkippedActionView,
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
  PARTNER_RESPONSE_LABELS,
  RULE_LABELS,
  SKIP_REASON_LABELS,
  SOURCE_LABELS,
  TIER_LABELS,
} from '../format';
import { useUi } from '../store';
import { BADGE_TONES, OUTCOME_TONES, type SemanticTone } from '../tokens';
import { Badge, StatusText } from '../ui/Badge';
import { Card } from '../ui/Card';
import { cx } from '../ui/cx';

// The engine's tables as the API returns them. Nothing here computes or reorders a figure.

const EYEBROW = 'eyebrow';
// An evidence id as a small mono chip; it is visibly clickable, so it takes no underline.
// The link to a figure's evidence: one quiet word on the working screens. The code itself is in its tooltip,
// the evidence drawer and the audit log.
const EV_CHIP = 'no-underline shrink-0 whitespace-nowrap text-caption text-ink-muted hover:text-brand';

/** A figure or rule id that opens the evidence record behind it. */
function Ev({ id, children, className = '' }: { id: string | undefined; children: ReactNode; className?: string }) {
  const open = useUi((s) => s.openEvidence);
  if (!id) return <span className={className}>{children}</span>;
  return (
    <button
      type="button"
      title={id}
      onClick={() => open(id)}
      // The dotted line shows on hover only: a table where every figure is underlined reads as a page of links.
      // A chip passes no-underline, as it is already visibly clickable.
      className={
        className.includes('no-underline')
          ? className
          : `decoration-ink-faint decoration-dotted underline-offset-4 hover:underline ${className}`
      }
    >
      {children}
    </button>
  );
}

const sourceText = (s: RepaymentSource) =>
  `${SOURCE_LABELS[s.kind] ?? s.kind}${s.document_id ? ` ${s.document_id}` : ''}${s.week ? `, tuần ${s.week}` : ''} · ${formatDate(s.date)}`;

const ruleText = (rule: string) => RULE_LABELS[rule] ?? rule;

// A label that also runs mid-sentence, set on its own with a capital first letter.
const sentence = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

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
            Căn cứ ↗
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
  const source = chosen?.repayment_source;
  return (
    <Card padding="none" className="overflow-hidden">
      {/* Two lines: the verdict and the product it picked, then the figures behind it as one strip that wraps on
          a narrow card. The card has no coloured edge; only a conclusion against lending turns the verdict rose. */}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-tile py-3">
        <h2 className={cx('text-display-sm', tone === 'danger' ? 'text-rose-ink' : 'text-ink')}>
          {OUTCOME_LABELS[decision.outcome] ?? decision.outcome}
        </h2>
        {chosen && (
          <p className="min-w-0 text-title text-ink">
            {chosen.product_name}
            <span className="ml-2 whitespace-nowrap font-mono text-caption text-ink-muted">
              {chosen.product_id}
              {!chosen.is_vpbank && ` · ${chosen.provider}`}
            </span>
          </p>
        )}
        <Ev id={decision.evidence_id} className={`${EV_CHIP} ml-auto`}>
          Căn cứ ↗
        </Ev>
      </div>
      {chosen && (
        <dl className="flex flex-wrap gap-x-5 gap-y-2 px-tile py-3">
          <Metric label="Số tiền" note={`phủ ${formatPct(chosen.coverage)}`}>
            <Ev id={chosen.evidence.P01} className={FIGURE_LINK}>
              {formatAmount(chosen.amount)} đ
            </Ev>
          </Metric>
          <Metric label="Chi phí ước tính" note={`lãi ${formatPct(chosen.rate)}/năm`}>
            <Ev id={chosen.evidence.P04} className={FIGURE_LINK}>
              {formatAmount(chosen.cost)} đ
            </Ev>
          </Metric>
          {source ? (
            <Metric
              // The last figure takes what is left of the line; its note wraps there before the figure drops a line.
              className="min-w-0 flex-1 sm:min-w-[16rem]"
              label="Trả nợ dự kiến"
              note={
                <>
                  {SOURCE_LABELS[source.kind] ?? source.kind}
                  {source.document_id && <span className="whitespace-nowrap"> {source.document_id}</span>}
                  {source.week && `, tuần ${source.week}`}
                </>
              }
            >
              {formatDate(source.date)}
            </Metric>
          ) : (
            <Metric className="min-w-0 flex-1 sm:min-w-[16rem]" label="Trả nợ dự kiến" note="chưa có nguồn trả nợ">
              <span className="text-rose-ink">Chưa có</span>
            </Metric>
          )}
        </dl>
      )}
    </Card>
  );
}

/** One figure in the verdict's strip: a quiet label, the figure, and a short note, read along one baseline; on a
 * narrow card the note drops below the figure instead of running past the card's edge. */
function Metric({
  label,
  note,
  children,
  className,
}: {
  label: string;
  note: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex flex-wrap items-baseline gap-x-2', className)}>
      <dt className="shrink-0 whitespace-nowrap text-caption text-ink-muted">{label}</dt>
      <dd className="shrink-0 whitespace-nowrap text-title text-ink tabular-nums">{children}</dd>
      <dd className="min-w-0 text-caption text-ink-muted">{note}</dd>
    </div>
  );
}
export function OfferComparison({ evaluation }: { evaluation: EvaluationView }) {
  const { decision, offers, products, vpbank_alternative } = evaluation;
  const blocked = products.filter((p) => !p.eligible);
  return (
    <div className="space-y-5">
      {offers.length === 0 ? (
        <p className="text-sm text-ink-muted">Hệ thống không định giá phương án vay nào cho hồ sơ này.</p>
      ) : (
        <>
          {!decision.product_id && (
            <p className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
              Hệ thống không đề xuất phương án vay nào cho hồ sơ này. Các phương án dưới đây chỉ để RM đối chiếu.
            </p>
          )}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-display-sm">So sánh phương án</h2>
              <p className="mt-1 text-caption text-ink-muted">
                Phương án kịp hạn đứng trước; cùng mức đó, phương án đủ vốn hơn rồi chi phí thấp hơn đứng trước.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3].map((tier) => (
                <Badge key={tier} size="sm" tone={TIER_TONES[tier]} dot>
                  {sentence(TIER_LABELS[tier])}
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

const TIER_TONES: Record<number, SemanticTone> = { 1: 'neutral', 2: 'warn', 3: 'danger' };

/** The engine's first option beside the nearest VPBank one (V01), or the runner-up when the first is VPBank's,
 * row by row, with why the first ranks first. Every figure is the engine's; the page only lines them up. */
export function TopTwo({ evaluation }: { evaluation: EvaluationView }) {
  const { offers, vpbank_alternative: alt } = evaluation;
  const first = offers.find((o) => o.chosen) ?? offers[0];
  if (!first) return <p className="text-sm text-ink-muted">Hệ thống không định giá phương án vay nào cho hồ sơ này.</p>;
  const vpbank = alt && !first.is_vpbank ? offers.find((o) => o.product_id === alt.product_id) : undefined;
  const second = vpbank ?? offers.find((o) => o !== first);
  const cols = second ? [first, second] : [first];
  const rows: [string, (o: OfferView) => ReactNode][] = [
    [
      'Số tiền',
      (o) => (
        <>
          <Ev id={o.evidence.P01}>{formatVnd(o.amount)}</Ev>
          <span className="block text-caption text-ink-muted">phủ {formatPct(o.coverage)} nhu cầu</span>
        </>
      ),
    ],
    [
      'Chi phí ước tính',
      (o) => (
        <>
          <Ev id={o.evidence.P04}>{formatVnd(o.cost)}</Ev>
          <span className="block text-caption text-ink-muted">
            lãi {formatPct(o.rate)}/năm · phí {formatPct(o.fee_pct)}
          </span>
        </>
      ),
    ],
    [
      'Tiền về',
      (o) => (
        <>
          {formatDate(o.disbursement_date)}
          {!o.on_time && (
            <Badge size="sm" tone="danger" className="ml-2">
              Trễ hạn thanh toán
            </Badge>
          )}
        </>
      ),
    ],
    [
      'Thời điểm và mức vốn',
      // A chip only when the two columns differ; the same label twice in colour says nothing.
      (o) =>
        cols.every((c) => c.tier === o.tier) ? (
          sentence(TIER_LABELS[o.tier])
        ) : (
          <Badge size="sm" tone={TIER_TONES[o.tier]}>
            {sentence(TIER_LABELS[o.tier])}
          </Badge>
        ),
    ],
    ['Bảo đảm', (o) => COLLATERAL_LABELS[o.collateral] ?? o.collateral],
    ['Trả nợ từ', (o) => (o.repayment_source ? sourceText(o.repayment_source) : 'Chưa có nguồn trả nợ')],
    [
      'Cần lưu ý',
      (o) => (o.risk_flags.length === 0 ? 'Không có' : o.risk_flags.map((f) => RISK_FLAG_LABELS[f] ?? f).join(', ')),
    ],
  ];
  const reason = !second
    ? 'Chỉ có một phương án được định giá.'
    : first.tier !== second.tier
      ? `${first.product_name}: ${TIER_LABELS[first.tier]}; ${second.product_name}: ${TIER_LABELS[second.tier]}. Phương án kịp hạn và đủ vốn hơn đứng trước.`
      : `Cả hai phương án đều ${TIER_LABELS[first.tier]}; phương án đủ vốn hơn, rồi chi phí thấp hơn, đứng trước.`;
  return (
    <div>
      <h2 className="text-display-sm">So hai phương án đầu</h2>
      <p className="mt-1 text-caption text-ink-muted">
        {first.chosen
          ? `Phương án đề xuất và phương án ${vpbank ? 'VPBank gần nhất' : 'xếp thứ hai'}, so theo cùng các tiêu chí. Cột nền nhạt là phương án đề xuất.`
          : 'Hồ sơ này không có phương án nào được đề xuất. Hai phương án đủ điều kiện xếp đầu được so để tham khảo.'}
      </p>
      <div className="relative mt-4 overflow-x-auto">
        <table className="w-full min-w-[30rem] text-label tabular-nums">
          <thead>
            <tr className="border-b border-line">
              <th className="w-40 py-3 pr-4" />
              {/* The chosen offer is the column on a pale fill, so no chip has to say so. */}
              {cols.map((o) => (
                <th
                  key={o.product_id}
                  className={cx('px-3 py-3 text-left align-bottom font-normal', o.chosen && 'bg-paper-sunken')}
                >
                  <span className="block text-caption text-ink-muted">
                    {o.chosen ? 'Đề xuất' : o === vpbank ? 'VPBank gần nhất' : `Xếp thứ ${o.rank ?? '–'}`} ·{' '}
                    <span className="whitespace-nowrap">{o.product_id}</span>
                  </span>
                  <span className="mt-1 block font-medium text-ink">{o.product_name}</span>
                  <span className="block text-caption text-ink-muted">{o.provider}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell]) => (
              <tr key={label} className="border-b border-line last:border-b-0">
                <th className="py-3 pr-4 text-left align-top font-normal text-ink-muted">{label}</th>
                {cols.map((o) => (
                  <td key={o.product_id} className={cx('px-3 py-3 align-top text-ink', o.chosen && 'bg-paper-sunken')}>
                    {cell(o)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-label text-ink-soft">
        <span className="font-medium text-ink">Lý do xếp hạng:</span> {reason}
        {vpbank && alt?.cost_gap != null && alt.cost_gap > 0 && (
          <>
            {' '}
            Phương án VPBank đắt hơn{' '}
            <Ev id={alt.evidence_id} className="font-medium">
              {formatVnd(alt.cost_gap)}
            </Ev>{' '}
            so với phương án đề xuất.
          </>
        )}
      </p>
    </div>
  );
}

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
          title="Thứ hạng do hệ thống xếp"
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
          Loại khỏi xếp hạng: {RULE_LABELS[o.excluded_by] ?? o.excluded_by} ↗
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
        <Ev id={alt.evidence_id} className={EV_CHIP}>
          Căn cứ ↗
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

const RESPONSE_TONES: Record<string, SemanticTone> = { chua_xac_nhan: 'warn', dong_y: 'ok', tu_choi: 'neutral' };

export function ActionList({
  actions,
  skipped,
  plan,
  respond,
}: {
  actions: ActionView[];
  skipped: SkippedActionView[];
  /** H03: each counterparty's answer; null for a viewer who may not see it. */
  plan: PlanView | null;
  /** The controls to record a counterparty's answer, when the viewer may. */
  respond?: (rule: string) => ReactNode;
}) {
  return (
    <>
      {actions.length === 0 ? (
        <p className="text-sm text-ink-muted">Hồ sơ này không có biện pháp nào thay cho khoản vay.</p>
      ) : (
        <ActionItems actions={actions} plan={plan} respond={respond} />
      )}
      {skipped.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className={EYEBROW}>Không áp dụng cho hồ sơ này</p>
          <ul className="mt-2 space-y-2">
            {skipped.map((s) => (
              <li key={s.rule_id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-label">
                {/* On a phone the action takes its own line and the reason the next. */}
                <span className="w-full font-medium text-ink sm:w-auto">{ACTION_TITLES[s.rule_id] ?? s.rule_id}:</span>
                <span className="min-w-0 flex-1 text-ink-soft">{SKIP_REASON_LABELS[s.reason] ?? s.reason}</span>
                <Ev id={s.evidence_id} className={EV_CHIP}>
                  Căn cứ ↗
                </Ev>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function ActionItems({
  actions,
  plan,
  respond,
}: {
  actions: ActionView[];
  plan: PlanView | null;
  respond?: (rule: string) => ReactNode;
}) {
  return (
    <ul className="divide-y divide-line">
      {actions.map((a) => {
        const answer = plan?.responses.find((r) => r.action === a.rule_id);
        return (
          <li key={a.rule_id} className="@container py-5 text-sm tabular-nums first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink">{ACTION_TITLES[a.rule_id] ?? a.rule_id}</p>
              <span className="flex items-center gap-2">
                {answer && (
                  <StatusText tone={RESPONSE_TONES[answer.response] ?? 'neutral'}>
                    {PARTNER_RESPONSE_LABELS[answer.response] ?? answer.response}
                  </StatusText>
                )}
                <Ev id={a.evidence_id} className={EV_CHIP}>
                  Căn cứ ↗
                </Ev>
              </span>
            </div>
            {a.document ? (
              <>
                {/* Four across only when the card is wide enough for each label on one line. */}
                <dl className="mt-3 grid gap-4 text-xs @md:grid-cols-2 @3xl:grid-cols-4">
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
                  Biện pháp chỉ được tính khi đối tác đồng ý. Trước đó, kết luận vẫn dựa trên dòng tiền hiện tại.
                  {answer?.note && <span className="block text-ink-soft">Ghi chú: {answer.note}</span>}
                </p>
                {answer && respond?.(a.rule_id)}
              </>
            ) : (
              <p className="mt-2 text-ink-soft">
                Mỗi tháng chi vượt thu <span className="fig">{formatVnd(a.amount)}</span>.
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
