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
  ITEM_LABELS,
  OUTCOME_LABELS,
  PARTNER_RESPONSE_LABELS,
  RULE_LABELS,
  SKIP_REASON_LABELS,
  SOURCE_LABELS,
  TIER_LABELS,
} from '../format';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize, terms } from '../terms';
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
  `${SOURCE_LABELS[s.kind] ?? s.kind}${s.document_id ? ` ${s.document_id}` : ''}${s.week ? tr(`, tuần ${s.week}`, `, week ${s.week}`) : ''} · ${formatDate(s.date)}`;

const days = (n: number) => tr(`${n} ngày`, `${n} ${n === 1 ? 'day' : 'days'}`);

/** What the product asks as collateral. "Tùy chọn" is the product's rule; the P10 flag says it applies here. */
const collateralText = (o: OfferView) =>
  o.collateral === 'tuy_chon' && o.risk_flags.includes('can_tsbd')
    ? tr('Có yêu cầu với hồ sơ này', 'Required for this case')
    : (COLLATERAL_LABELS[o.collateral] ?? o.collateral);

const ruleText = (rule: string) => RULE_LABELS[rule] ?? rule;

// A label that also runs mid-sentence, set on its own with a capital first letter.
const sentence = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

// P10 flags as the engine names them.
const RISK_FLAG_LABELS: Record<string, string> = terms.co_rui_ro;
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
  if (available === true) return { mark: '✓', label: tr('Đã có trong hồ sơ', 'On file'), className: 'text-mint-ink' };
  if (available === false) return { mark: '✗', label: tr('Cần bổ sung', 'Needed'), className: 'text-butter-ink' };
  return {
    mark: '?',
    label: tr('Chưa có thông tin, cần hỏi khách hàng', 'No information, ask the customer'),
    className: 'text-ink-faint',
  };
}

function OfferRisksAndDocuments({ offer }: { offer: OfferView }) {
  const missing = offer.documents.filter((d) => d.available === false).length;
  return (
    <div className="space-y-3 text-caption">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-ink-muted">{tr('Lưu ý', 'Notes')}</span>
        {offer.risk_flags.length === 0 ? (
          <Badge size="sm" tone="ok" dot>
            {tr('Không có lưu ý', 'Nothing to note')}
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
          <span>{tr('Giấy tờ bắt buộc', 'Required documents')}</span>
          <span className="text-ink-muted">{offer.documents.length}</span>
          {missing > 0 && (
            <Badge size="sm" tone="warn">
              {tr(<>thiếu {missing}</>, <>{missing} missing</>)}
            </Badge>
          )}
          <Ev id={offer.evidence.P09} className={`ml-auto ${EV_CHIP}`}>
            {tr('Xem căn cứ', 'Evidence')}
          </Ev>
        </summary>
        <ul className="mt-2.5 grid gap-x-4 gap-y-1.5 rounded-control bg-paper-sunken px-3.5 py-3 @xl:grid-cols-2">
          {offer.documents.map((d) => {
            const s = documentStatus(d.available);
            return (
              <li key={d.code} className="flex gap-1.5" title={s.label}>
                <span className={`w-3 shrink-0 font-semibold ${s.className}`}>{s.mark}</span>
                <span className={d.available === false ? 'text-butter-ink' : 'text-ink-soft'}>
                  {ITEM_LABELS[d.code] ?? localize(d.name)}
                </span>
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
          {tr('Xem căn cứ', 'Evidence')}
        </Ev>
      </div>
      {chosen && (
        <dl className="flex flex-wrap gap-x-5 gap-y-2 px-tile py-3">
          <Metric
            label={tr('Số tiền đề xuất', 'Proposed amount')}
            note={tr(
              `đáp ứng ${formatPct(chosen.coverage)} nhu cầu vốn dự kiến`,
              `covers ${formatPct(chosen.coverage)} of projected funding need`,
            )}
          >
            <Ev id={chosen.evidence.P01} className={FIGURE_LINK}>
              {formatAmount(chosen.amount)} {tr('đ', '₫')}
            </Ev>
          </Metric>
          <Metric
            label={tr('Tổng chi phí ước tính', 'Estimated total cost')}
            note={tr(`lãi ${formatPct(chosen.rate)}/năm`, `interest ${formatPct(chosen.rate)}/year`)}
          >
            <Ev id={chosen.evidence.P04} className={FIGURE_LINK}>
              {formatAmount(chosen.cost)} {tr('đ', '₫')}
            </Ev>
          </Metric>
          {source ? (
            <Metric
              // The last figure takes what is left of the line; its note wraps there before the figure drops a line.
              className="min-w-0 flex-1 sm:min-w-[16rem]"
              label={tr('Ngày trả nợ dự kiến', 'Expected repayment')}
              note={
                <>
                  {SOURCE_LABELS[source.kind] ?? source.kind}
                  {source.document_id && <span className="whitespace-nowrap"> {source.document_id}</span>}
                  {source.week && tr(`, tuần ${source.week}`, `, week ${source.week}`)}
                </>
              }
            >
              {formatDate(source.date)}
            </Metric>
          ) : (
            <Metric
              className="min-w-0 flex-1 sm:min-w-[16rem]"
              label={tr('Nguồn trả nợ dự kiến', 'Repayment source')}
              note=""
            >
              <span className="text-rose-ink">{tr('Chưa xác định', 'Not identified')}</span>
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
        <p className="text-sm text-ink-muted">
          {tr('Chưa có phương án vay để so sánh.', 'No loan options to compare yet.')}
        </p>
      ) : (
        <>
          {!decision.product_id && (
            <p className={`rounded-control p-3.5 text-label ${BADGE_TONES.warn}`}>
              {tr(
                'Hồ sơ này chưa được đề xuất vay. Các phương án dưới đây chỉ để RM đối chiếu.',
                'Borrowing is not yet proposed for this case. The options below are only for the RM to compare.',
              )}
            </p>
          )}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-display-sm">{tr('Tất cả phương án vay', 'All loan options')}</h2>
              <p className="mt-1 text-caption text-ink-muted">
                {tr(
                  'Xếp theo khả năng kịp hạn, rồi mức đáp ứng nhu cầu vốn, rồi chi phí ước tính.',
                  'Ranked by meeting the deadline, then coverage of the funding need, then estimated cost.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3].map((tier) => (
                <Badge key={tier} size="sm" tone={TIER_TONES[tier]} dot>
                  {tr('Nhóm', 'Group')} {tier} · {sentence(TIER_LABELS[tier])}
                </Badge>
              ))}
            </div>
          </div>
          <OfferCards offers={offers} />
          <p className="text-caption leading-relaxed text-ink-muted">
            {tr(
              'Lãi suất, phí và thời gian giải ngân là số liệu minh họa của bản demo. Danh sách giấy tờ theo loại nguồn tài trợ là giả định để tham khảo. Ký hiệu: ✓ đã có trong hồ sơ, ✗ cần bổ sung, ? chưa có thông tin.',
              'Rates, fees and disbursement times are illustrative demo figures. The document lists by funding type are assumptions for reference. Key: ✓ on file, ✗ needed, ? no information.',
            )}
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
export function TopTwo({
  evaluation,
  fundsDatePassed,
}: {
  evaluation: EvaluationView;
  /** The chosen offer's funds date is behind today and no response date gives a newer estimate. */
  fundsDatePassed: boolean;
}) {
  const { offers, vpbank_alternative: alt } = evaluation;
  const first = offers.find((o) => o.chosen) ?? offers[0];
  if (!first)
    return (
      <p className="text-sm text-ink-muted">
        {tr('Chưa có phương án vay để so sánh.', 'No loan options to compare yet.')}
      </p>
    );
  const vpbank = alt && !first.is_vpbank ? offers.find((o) => o.product_id === alt.product_id) : undefined;
  const second = vpbank ?? offers.find((o) => o !== first);
  const cols = second ? [first, second] : [first];
  const rows: [string, (o: OfferView) => ReactNode][] = [
    [
      tr('Số tiền đề xuất', 'Proposed amount'),
      (o) => (
        <>
          <Ev id={o.evidence.P01}>{formatVnd(o.amount)}</Ev>
          <span className="block text-caption text-ink-muted">
            {tr(
              <>đáp ứng {formatPct(o.coverage)} nhu cầu vốn dự kiến</>,
              <>covers {formatPct(o.coverage)} of projected funding need</>,
            )}
          </span>
        </>
      ),
    ],
    [
      tr('Tổng chi phí ước tính', 'Estimated total cost'),
      (o) => (
        <>
          <Ev id={o.evidence.P04}>{formatVnd(o.cost)}</Ev>
          <span className="block text-caption text-ink-muted">
            {tr(
              <>
                lãi {formatPct(o.rate)}/năm · phí {formatPct(o.fee_pct)}
              </>,
              <>
                interest {formatPct(o.rate)}/year · fee {formatPct(o.fee_pct)}
              </>,
            )}
          </span>
        </>
      ),
    ],
    [
      tr('Ngày giải ngân ước tính', 'Estimated disbursement'),
      (o) => (
        <>
          {formatDate(o.disbursement_date)}
          {!o.on_time && (
            <Badge size="sm" tone="danger" className="ml-2">
              {tr('Không kịp hạn thanh toán', 'Misses payment deadline')}
            </Badge>
          )}
          {o.chosen && fundsDatePassed && (
            <span className="mt-1 block text-caption font-medium text-butter-ink">
              {tr('Cần cập nhật ngày dự kiến có vốn', 'Expected funding date needs updating')}
            </span>
          )}
        </>
      ),
    ],
    [
      tr('Khả năng đáp ứng', 'Ability to meet need'),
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
    [tr('Tài sản bảo đảm', 'Collateral'), collateralText],
    [
      tr('Nguồn trả nợ dự kiến', 'Repayment source'),
      (o) =>
        o.repayment_source
          ? sourceText(o.repayment_source)
          : tr('Chưa xác định được nguồn trả nợ', 'No repayment source identified'),
    ],
    [
      tr('Cần lưu ý', 'To note'),
      (o) =>
        o.risk_flags.length === 0
          ? tr('Không có', 'None')
          : o.risk_flags.map((f) => RISK_FLAG_LABELS[f] ?? f).join(', '),
    ],
  ];
  const reason = !second
    ? tr('Chỉ có một phương án vay để xem xét.', 'There is only one loan option to consider.')
    : first.tier !== second.tier
      ? tr(
          `${first.product_name} ${TIER_LABELS[first.tier]}. ${second.product_name} ${TIER_LABELS[second.tier]}.`,
          `${first.product_name}: ${TIER_LABELS[first.tier]}. ${second.product_name}: ${TIER_LABELS[second.tier]}.`,
        )
      : tr(
          `Cả hai phương án ${TIER_LABELS[first.tier]}. Phương án đáp ứng nhiều vốn hơn, rồi chi phí thấp hơn, được xếp trước.`,
          `Both options: ${TIER_LABELS[first.tier]}. The one covering more of the need, then costing less, ranks first.`,
        );
  return (
    <div>
      <h2 className="text-display-sm">{tr('So sánh phương án vay', 'Compare loan options')}</h2>
      <p className="mt-1 text-caption text-ink-muted">
        {first.chosen
          ? tr(
              `Phương án đề xuất (cột nền nhạt) bên cạnh ${vpbank ? 'phương án đối chiếu của VPBank' : 'phương án xếp thứ hai'}.`,
              `The proposed option (shaded column) beside ${vpbank ? 'the VPBank alternative' : 'the second-ranked option'}.`,
            )
          : tr(
              'Hồ sơ này chưa được đề xuất vay. Hai phương án đủ điều kiện xếp đầu dưới đây chỉ để tham khảo.',
              'Borrowing is not yet proposed for this case. The two top-ranked eligible options below are for reference only.',
            )}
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
                    {o.chosen
                      ? tr('Phương án đề xuất', 'Proposed option')
                      : o === vpbank
                        ? tr('Phương án đối chiếu · VPBank', 'Alternative · VPBank')
                        : tr(`Xếp thứ ${o.rank ?? '–'}`, `Ranked ${o.rank ?? '–'}`)}{' '}
                    · <span className="whitespace-nowrap">{o.product_id}</span>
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
        <span className="font-medium text-ink">{tr('Lý do xếp hạng:', 'Ranking reason:')}</span> {reason}
        {vpbank && alt?.cost_gap != null && alt.cost_gap > 0 && (
          <>
            {' '}
            {tr(
              <>
                Chi phí ước tính của {first.product_name} thấp hơn {vpbank.product_name}{' '}
                <Ev id={alt.evidence_id} className="font-medium">
                  {formatVnd(alt.cost_gap)}
                </Ev>
                .
              </>,
              <>
                The estimated cost of {first.product_name} is{' '}
                <Ev id={alt.evidence_id} className="font-medium">
                  {formatVnd(alt.cost_gap)}
                </Ev>{' '}
                lower than {vpbank.product_name}.
              </>,
            )}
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
          title={tr('Thứ tự xếp hạng', 'Rank')}
        >
          {o.rank ?? '–'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-title text-ink">{o.product_name}</span>
            {o.chosen && (
              <Badge size="sm" tone="info" dot>
                {tr('Phương án đề xuất', 'Proposed option')}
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
            {tr('Nhóm', 'Group')} {o.tier}
          </Badge>
        </Ev>
      </header>

      {o.excluded_by && (
        <Ev
          id={o.evidence[o.excluded_by]}
          className={`no-underline mx-tile mb-4 block rounded-control px-3.5 py-2.5 text-left text-caption ${BADGE_TONES.danger}`}
        >
          {tr('Không xếp hạng vì:', 'Not ranked because:')} {RULE_LABELS[o.excluded_by] ?? o.excluded_by}
        </Ev>
      )}

      {/* The order an RM reads an offer in: how much, at what cost, when the money lands, for how long. */}
      <dl className={`${STAT_ROW} border-line border-y px-tile py-4`}>
        <Stat
          label={tr('Số tiền (đ)', 'Amount (₫)')}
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
          label={tr('Tổng chi phí ước tính (đ)', 'Est. total cost (₫)')}
          value={
            <Ev id={o.evidence.P04} className={FIGURE_LINK}>
              {formatAmount(o.cost)}
            </Ev>
          }
        >
          <Ev id={o.evidence.P03} className={FIGURE_LINK}>
            {tr(<>lãi {formatPct(o.rate)}/năm</>, <>interest {formatPct(o.rate)}/year</>)}
          </Ev>
          <span className="block">{tr(<>phí {formatPct(o.fee_pct)}</>, <>fee {formatPct(o.fee_pct)}</>)}</span>
        </Stat>
        <Stat label={tr('Ngày giải ngân ước tính', 'Est. disbursement')} value={formatDate(o.disbursement_date)}>
          {tr(<>sau {o.disbursement_days} ngày xử lý</>, <>after {days(o.disbursement_days)} of processing</>)}
          <Ev
            id={o.evidence.P05}
            className={cx(FIGURE_LINK, 'flex items-center gap-1.5', o.on_time ? 'text-mint-ink' : 'text-rose-ink')}
          >
            <span className={`dot ${o.on_time ? 'bg-mint-ink' : 'bg-rose-ink'}`} />
            {o.on_time
              ? tr('Kịp hạn thanh toán', 'Meets payment deadline')
              : tr('Không kịp hạn thanh toán', 'Misses payment deadline')}
          </Ev>
        </Stat>
        <Stat
          label={tr('Thời gian dùng vốn', 'Period of use')}
          value={
            <Ev id={o.evidence.P02} className={FIGURE_LINK}>
              {days(o.days_of_use)}
            </Ev>
          }
        >
          {tr(<>tối đa {o.max_tenor_days} ngày</>, <>max. {days(o.max_tenor_days)}</>)}
        </Stat>
      </dl>

      <div className="space-y-3 px-tile pt-4 pb-5">
        <p className="text-caption text-ink-muted">
          {tr('Tài sản bảo đảm:', 'Collateral:')} <span className="text-ink">{collateralText(o)}</span>
          <span className="mx-2 text-ink-faint">·</span>
          {tr('Nguồn trả nợ dự kiến:', 'Expected repayment source:')}{' '}
          {o.repayment_source ? (
            <span className="text-ink">{sourceText(o.repayment_source)}</span>
          ) : (
            <span className="text-rose-ink">{tr('Chưa xác định', 'Not identified')}</span>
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
        {tr('Phương án đối chiếu · VPBank', 'Alternative · VPBank')} ·{' '}
        <Ev id={alt.evidence_id} className={EV_CHIP}>
          {tr('Xem căn cứ', 'Evidence')}
        </Ev>
      </p>
      {blocking.length > 0 ? (
        <>
          <p className="mt-1.5">
            <span className="font-mono font-medium">{alt.product_id}</span>{' '}
            {tr('chưa đáp ứng điều kiện:', 'does not yet meet:')} {blocking.map(ruleText).join(', ')}.
          </p>
          {(alt.fix_hints ?? []).map((hint) => (
            <p key={hint} className="mt-1 text-ink-soft">
              {tr('Việc cần làm:', 'What to do:')} {localize(hint)}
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
                label={tr('Số tiền (đ)', 'Amount (₫)')}
                value={
                  <Ev id={alt.evidence_id} className={FIGURE_LINK}>
                    {formatAmount(alt.amount)}
                  </Ev>
                }
              />
            )}
            {alt.cost != null && (
              <Stat
                label={tr('Tổng chi phí ước tính (đ)', 'Est. total cost (₫)')}
                value={
                  <Ev id={alt.evidence_id} className={FIGURE_LINK}>
                    {formatAmount(alt.cost)}
                  </Ev>
                }
              />
            )}
            {alt.cost_gap != null && (
              <Stat
                label={tr('Chênh lệch với phương án đề xuất (đ)', 'Gap vs. proposed (₫)')}
                value={
                  <Ev
                    id={alt.evidence_id}
                    className={cx(FIGURE_LINK, gap > 0 ? 'text-rose-ink' : gap < 0 ? 'text-mint-ink' : 'text-ink')}
                  >
                    {gap > 0 ? `+${formatAmount(gap)}` : gap < 0 ? `−${formatAmount(-gap)}` : tr('Bằng nhau', 'Equal')}
                  </Ev>
                }
              >
                {gap > 0
                  ? tr('chi phí cao hơn', 'higher cost')
                  : gap < 0
                    ? tr('chi phí thấp hơn', 'lower cost')
                    : tr('cùng chi phí', 'same cost')}
              </Stat>
            )}
          </dl>
          {alt.tier != null && alt.chosen_tier != null && (
            <p className="mt-3 text-caption text-ink-muted">
              {alt.tier === alt.chosen_tier
                ? tr(
                    `Cùng nhóm với phương án đề xuất: ${TIER_LABELS[alt.tier]}.`,
                    `Same group as the proposed option: ${TIER_LABELS[alt.tier]}.`,
                  )
                : tr(
                    `Phương án này ${TIER_LABELS[alt.tier]}. Phương án đề xuất ${TIER_LABELS[alt.chosen_tier]}.`,
                    `This option: ${TIER_LABELS[alt.tier]}. Proposed option: ${TIER_LABELS[alt.chosen_tier]}.`,
                  )}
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
      <summary className="cursor-pointer text-sm font-medium">
        {tr('Sản phẩm chưa đáp ứng điều kiện', 'Products not yet eligible')} ({products.length})
      </summary>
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
                {tr('Việc cần làm:', 'What to do:')} {localize(hint)}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}

const ACTION_TITLES: Record<string, string> = terms.bien_phap_khong_vay;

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
        <p className="text-sm text-ink-muted">
          {tr('Hồ sơ này chưa có biện pháp giảm nhu cầu vay.', 'This case has no measure to reduce borrowing yet.')}
        </p>
      ) : (
        <ActionItems actions={actions} plan={plan} respond={respond} />
      )}
      {skipped.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className={EYEBROW}>{tr('Không áp dụng cho hồ sơ này', 'Not applicable to this case')}</p>
          <ul className="mt-2 space-y-2">
            {skipped.map((s) => (
              <li key={s.rule_id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-label">
                {/* On a phone the action takes its own line and the reason the next. */}
                <span className="w-full font-medium text-ink sm:w-auto">{ACTION_TITLES[s.rule_id] ?? s.rule_id}:</span>
                <span className="min-w-0 flex-1 text-ink-soft">{SKIP_REASON_LABELS[s.reason] ?? s.reason}</span>
                <Ev id={s.evidence_id} className={EV_CHIP}>
                  {tr('Xem căn cứ', 'Evidence')}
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
                  {tr('Xem căn cứ', 'Evidence')}
                </Ev>
              </span>
            </div>
            {a.document ? (
              <>
                {/* Four across only when the card is wide enough for each label on one line. */}
                <dl className="mt-3 grid gap-4 text-xs @md:grid-cols-2 @3xl:grid-cols-4">
                  <div>
                    <dt className={EYEBROW}>{tr('Mã chứng từ · Đối tác', 'Document · Partner')}</dt>
                    <dd className="mt-1 text-sm text-ink">
                      <span className="font-mono text-xs">{a.document}</span>
                      {a.counterparty && <span className="block text-xs text-ink-muted">{a.counterparty}</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className={EYEBROW}>
                      {a.rule_id === 'N02'
                        ? tr('Số tiền còn phải thu', 'Amount receivable')
                        : tr('Số tiền còn phải trả', 'Amount payable')}
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-ink">{formatVnd(a.amount)}</dd>
                  </div>
                  <div>
                    <dt className={EYEBROW}>{tr('Hạn thanh toán đề xuất', 'Proposed due date')}</dt>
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
                    <dt className={EYEBROW}>{tr('Chi phí thực hiện · Nhu cầu vốn', 'Cost · Funding need')}</dt>
                    <dd className="mt-1 text-sm text-ink-soft">
                      {a.cost != null ? (
                        <span className="font-medium text-ink">{formatVnd(a.cost)}</span>
                      ) : (
                        tr('Chưa đủ dữ liệu', 'Not enough data')
                      )}
                      {/* Until the partner agrees this is a what-if, so the words say so. */}
                      {a.need_after != null && (
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          {answer?.response === 'dong_y'
                            ? tr('Nhu cầu vốn dự kiến', 'Projected funding need')
                            : tr('Nhu cầu vốn nếu đối tác đồng ý', 'Funding need if partner agrees')}{' '}
                          <span className="fig">{formatVnd(a.need_after)}</span>
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2.5 text-xs text-ink-muted">
                  {answer?.response === 'dong_y'
                    ? tr(
                        'Đối tác đã đồng ý. Xem phương án đề xuất ở cột bên cạnh.',
                        'The partner agreed. See the proposed option in the side column.',
                      )
                    : tr(
                        'Dự báo hiện tại dùng hạn thanh toán đã xác nhận. Số liệu trên là ước tính nếu đối tác đồng ý.',
                        'The current forecast uses confirmed due dates. The figures above are estimates if the partner agrees.',
                      )}
                  {answer?.note && (
                    <span className="block text-ink-soft">
                      {tr('Ghi chú:', 'Note:')} {answer.note}
                    </span>
                  )}
                </p>
                {answer && respond?.(a.rule_id)}
              </>
            ) : (
              <p className="mt-2 text-ink-soft">
                {tr(
                  'Chi phí vận hành mỗi tháng cao hơn lợi nhuận gộp',
                  'Monthly operating costs exceed gross profit by',
                )}{' '}
                <span className="fig">{formatVnd(a.amount)}</span>.
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
