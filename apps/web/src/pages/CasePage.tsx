import {
  type ActionView,
  type CaseDetail,
  type CashView,
  type DemoUser,
  getCaseOptions,
  recordConsentMutation,
  type StructureView,
} from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { errorText, noAnswer, refreshCase } from '../caseCache';
import { AssistantPanel } from '../components/AssistantPanel';
import { AuditLog } from '../components/AuditLog';
import {
  CaseLog,
  type CaseView,
  DocumentChecklist,
  EtaSection,
  EvidenceChip,
  ExistingLimitCheck,
  HandoffSection,
  LevelSteps,
  PartnerAnswer,
  Rereviews,
  TASK_VIEWS,
  TaskList,
  VIEW_LABELS,
} from '../components/CaseWork';
import { ChatWindow } from '../components/ChatWindow';
import { CustomerView } from '../components/CustomerView';
import { ActionList, OfferComparison, TopTwo, VerdictBar } from '../components/Evaluation';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { CheckList, ReviewPanel } from '../components/ReviewPanel';
import { SelectionAsk } from '../components/SelectionAsk';
import { SignInAgain } from '../components/SignInAgain';
import {
  ACTION_LABELS,
  CHANNEL_LABELS,
  CUSTOMER_STATE_LABELS,
  DOCUMENT_STATUS_LABELS,
  formatAmount,
  formatDate,
  formatDateTime,
  formatVnd,
  LEVEL_LABELS,
  NEED_PURPOSE_LABELS,
  OUTCOME_LABELS,
  PLAN_LABELS,
  SCOPE_LABELS,
  STATE_LABELS,
  shortVnd,
  TASK_LABELS,
} from '../format';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize, terms } from '../terms';
import { CHART_COLORS, STATE_TONES } from '../tokens';
import { Badge, StatusText } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, cardClass } from '../ui/Card';
import { cx } from '../ui/cx';

export function CasePage({ smeId, me }: { smeId: string; me: DemoUser }) {
  const detail = useQuery(getCaseOptions({ path: { sme_id: smeId } }));
  const [view, setView] = useState<CaseView>('dashboard');
  const [aiOpen, setAiOpen] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  if (detail.isPending) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-label text-ink-muted sm:px-6 lg:px-page">
        {tr('Đang tải hồ sơ…', 'Loading case…')}
      </div>
    );
  }
  // With no answer from the API the case stays on screen, and with it whatever the user was typing.
  if (!detail.data || (detail.isError && !noAnswer(detail.error))) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-label text-rose-ink sm:px-6 lg:px-page">
        {localize(errorText(detail.error))}
        <SignInAgain error={detail.error} />
      </div>
    );
  }

  const { summary, state, allowed_events, cash, evaluation, conversation } = detail.data;
  // The assistant exists only while the API allows this user to ask.
  const canAsk = allowed_events.includes('ask');
  const computed = Boolean(cash && evaluation);

  const staff = me.role !== 'khach_hang';
  const d_timing = (t?: string) => (t === 'tre_han' ? 'danger' : t === 'du_phong_song_song' ? 'warn' : 'neutral');
  const meta = [
    localize(summary.loai_hinh),
    localize(summary.nganh),
    SCOPE_LABELS[summary.pham_vi_tu_van] ?? summary.pham_vi_tu_van,
    ...(staff && computed ? [LEVEL_LABELS[detail.data.level] ?? String(detail.data.level)] : []),
    ...(detail.data.profile
      ? [
          tr(
            `Dữ liệu đến ngày ${formatDate(detail.data.profile.data_date)}`,
            `Data as of ${formatDate(detail.data.profile.data_date)}`,
          ),
        ]
      : []),
  ].join(' · ');
  // The payment deadline takes a colour only when H01 says the money may not land in time.
  const deadlineTone = d_timing(detail.data.eta?.timing);

  // A white bar floating on the canvas, as Clay's navigation does, pinned while the page scrolls. From xl it is
  // one row, as tall as the sidebar's brand row; narrower screens wrap it. The canvas behind it hides the
  // content scrolling under the gap above the bar.
  const d = detail.data;
  const open = (v: CaseView) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };

  // Under the title row, the RM's navigation and the case's next task share a second row of the same bar.
  // Sticky from lg only: on a phone the bar takes half the screen, so it scrolls away with the page.
  const subHeader = (
    <header className="z-30 bg-paper-sunken px-4 pt-3 sm:px-6 lg:sticky lg:top-0 lg:px-page">
      <div className="rounded-tile bg-paper shadow-tile">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 2xl:h-header 2xl:flex-nowrap 2xl:py-0">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 2xl:flex-nowrap">
            {/* Breadcrumb, name and id stay on one line. From 2xl the name keeps its width up to 32rem and the
              details beside it give way first; narrower, the name truncates, the details take a line of their own
              and the badges wrap on the line below, so nothing runs under anything else. */}
            <div className="flex min-w-0 items-center gap-x-3 max-2xl:basis-full 2xl:shrink-0">
              {staff && (
                <>
                  <Link to="/cases" search={{ q: '' }} className="shrink-0 text-label text-ink-muted hover:text-ink">
                    {tr('Hồ sơ', 'Cases')}
                  </Link>
                  <span aria-hidden="true" className="text-ink-faint">
                    /
                  </span>
                </>
              )}
              <h1
                className="min-w-0 truncate text-display-sm 2xl:max-w-lg 2xl:shrink-0"
                title={summary.ten_doanh_nghiep}
              >
                {summary.ten_doanh_nghiep}
              </h1>
              <Badge mono size="sm" className="shrink-0">
                {summary.sme_id}
              </Badge>
            </div>
            <p className="min-w-0 basis-full truncate text-caption text-ink-muted 2xl:basis-auto" title={meta}>
              {meta}
            </p>
          </div>
          {/* The state and the payment deadline as one line of text: the dot says whether the case waits on
              someone, and only a deadline H01 says may be missed turns rose. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-soft 2xl:shrink-0 2xl:flex-nowrap">
            {staff ? (
              <>
                <Badge tone={STATE_TONES[state] ?? 'neutral'} dot>
                  {STATE_LABELS[state] ?? state}
                </Badge>
                {detail.data.eta?.deadline && (
                  <>
                    <span aria-hidden="true" className="text-ink-faint max-sm:hidden">
                      ·
                    </span>
                    <span
                      title={
                        detail.data.eta.days_to_deadline != null
                          ? tr(
                              `Cách ngày chốt dữ liệu ${detail.data.eta.days_to_deadline} ngày`,
                              `${detail.data.eta.days_to_deadline} ${detail.data.eta.days_to_deadline === 1 ? 'day' : 'days'} from the data cut-off date`,
                            )
                          : undefined
                      }
                      className={cx('tabular-nums', deadlineTone === 'danger' && 'font-medium text-rose-ink')}
                    >
                      {tr('Hạn thanh toán', 'Payment due')} {formatDate(detail.data.eta.deadline)}
                    </span>
                  </>
                )}
              </>
            ) : (
              // Customers read the state in their own words, never the internal workflow's.
              <StatusText
                tone={
                  state === 'da_gui'
                    ? 'ok'
                    : state === 'da_thu_hoi'
                      ? 'danger'
                      : state === 'da_dong'
                        ? 'neutral'
                        : 'warn'
                }
              >
                {CUSTOMER_STATE_LABELS[state] ?? tr('Đang xử lý', 'In progress')}
              </StatusText>
            )}
          </div>
        </div>
        {staff && computed && (
          <CaseNav view={view} onOpen={open} detail={d} onAsk={canAsk ? () => setAiOpen(true) : undefined} />
        )}
      </div>
      {detail.isError && (
        <p role="alert" className="px-5 pt-2 text-caption text-rose-ink">
          {tr(
            'Chưa cập nhật được hồ sơ, số liệu đang hiển thị có thể đã cũ.',
            'Could not update the case; the figures shown may be out of date.',
          )}{' '}
          {localize(errorText(detail.error))}
        </p>
      )}
    </header>
  );

  if (me.role === 'khach_hang') {
    return (
      <div>
        {subHeader}
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-page">
          <CustomerView smeId={smeId} detail={detail.data} />
        </div>
      </div>
    );
  }

  // Each view is a main column and a narrow column beside it, as the RM wireframes lay out every step.
  const body = (() => {
    if (!(computed && cash && evaluation && d.eta && d.handoff)) {
      return (
        <Columns>
          {state === 'da_thu_hoi' && (
            <Card tone="oat">
              <p className="text-label font-medium text-rose-ink">
                {tr('Khách đã rút chấp thuận sử dụng dữ liệu', 'The customer has withdrawn consent to use their data')}
              </p>
              <p className="mt-1 text-label text-ink-muted">
                {tr(
                  'Hồ sơ đã dừng. Kết quả phân tích và bản tư vấn không còn hiển thị, nhật ký vẫn được giữ. Hệ thống chỉ phân tích lại khi khách cho phép sử dụng dữ liệu trở lại.',
                  'The case has stopped. The analysis results and the advice are no longer shown; the log is kept. The system analyses again only when the customer allows their data to be used again.',
                )}
              </p>
            </Card>
          )}
          {allowed_events.includes('record_consent') && <ConsentCard smeId={smeId} />}
          <Card>
            <AuditLog smeId={smeId} />
          </Card>
        </Columns>
      );
    }
    switch (view) {
      case 'dashboard':
        return (
          <Columns
            aside={
              <>
                {/* The conclusion, level and deadline are already in the verdict card and the header; this card
                    keeps only what is said nowhere else. */}
                <SideCard title={tr('Tiến độ hồ sơ', 'Case progress')}>
                  <dl className="divide-y divide-line text-label">
                    {[
                      [
                        tr('Giấy tờ đã xác minh', 'Documents verified'),
                        `${d.document_counts.da_xac_minh ?? 0}/${d.documents.length}`,
                      ],
                      [tr('Điều kiện bàn giao đã đáp ứng', 'Handoff conditions met'), `${d.handoff.conditions_met}/3`],
                      ...(d.eta.processing_deadline
                        ? [[tr('Hạn xử lý hồ sơ', 'Processing deadline'), formatDate(d.eta.processing_deadline)]]
                        : []),
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                        <dt className="text-ink-soft">{k}</dt>
                        <dd className="font-medium text-ink tabular-nums">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {d.stated_need && (
                    <p className="mt-3 border-t border-line pt-3 text-caption text-ink-muted">
                      {tr(
                        'Nhu cầu vốn do khách ước tính (tham khảo):',
                        "Customer's own funding estimate (for reference):",
                      )}{' '}
                      {formatVnd(d.stated_need.amount)} ·{' '}
                      {NEED_PURPOSE_LABELS[d.stated_need.purpose] ?? d.stated_need.purpose}
                      {d.stated_need.needed_by &&
                        tr(
                          ` · Ngày cần có vốn ${formatDate(d.stated_need.needed_by)}`,
                          ` · Funds needed by ${formatDate(d.stated_need.needed_by)}`,
                        )}
                    </p>
                  )}
                </SideCard>
                <SideCard title={tr('Lịch sử trạng thái', 'Status history')}>
                  <CaseLog detail={d} />
                </SideCard>
                {d.rereviews.length === 0 && (
                  <p className="px-2 text-caption text-ink-muted">
                    {tr(
                      'Khi có ngày phản hồi hoặc kết quả xác minh mới, hệ thống đánh giá lại và giữ kết quả trước để so sánh.',
                      'When there is a new response date or verification result, the system reassesses and keeps the previous result for comparison.',
                    )}
                  </p>
                )}
              </>
            }
          >
            <VerdictBar evaluation={evaluation} />
            <Card>
              <TaskList detail={d} onOpen={open} />
            </Card>
            <KpiCards cash={cash} />
            {d.rereviews.length > 0 && (
              <Card>
                <Rereviews detail={d} />
              </Card>
            )}
          </Columns>
        );
      case 'cash':
        return (
          <Columns
            aside={
              <>
                <StructureCard structure={evaluation.structure} />
                <SideCard title={tr('Điểm cần xác minh', 'Points to verify')}>
                  {d.uncertainties.length > 0 ? (
                    <ul className="list-disc space-y-1.5 pl-4 text-label text-ink-soft">
                      {d.uncertainties.map((u) => (
                        <li key={u.text}>{localize(u.text)}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-label text-ink-muted">
                      {tr('Không còn điểm cần xác minh.', 'Nothing left to verify.')}
                    </p>
                  )}
                </SideCard>
                {/* D02 pauses lending: the next step is operating advice in the draft, not the financing options. */}
                {evaluation.decision.rule_id === 'D02' ? (
                  <NextLink label={tr('Mở bản tư vấn', 'Open the advice')} onClick={() => open('draft')} />
                ) : (
                  <NextLink label={tr('Xem phương án vốn', 'View funding options')} onClick={() => open('offers')} />
                )}
              </>
            }
          >
            <KpiCards cash={cash} />
            <Card>
              <CashChart cash={cash} deferral={evaluation.actions.find((a) => a.rule_id === 'N01')} />
            </Card>
            {summary.ngay_chi_trong_yeu && (
              <Card>
                <h3 className="text-title">
                  {tr('Số dư vào ngày', 'Balance on')} {formatDate(summary.ngay_chi_trong_yeu)} ·{' '}
                  {tr('Chưa đủ dữ liệu', 'Not enough data')}
                </h3>
                {d.eta.critical_bill && d.eta.critical_bill_amount != null && (
                  <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-control bg-paper-sunken px-3.5 py-3 text-label">
                    <span className="text-ink-muted">
                      {tr('Khoản phải trả lớn nhất đến hạn', 'Largest payment due')}
                    </span>
                    <span className="whitespace-nowrap text-ink">{d.eta.critical_bill}</span>
                    <span className="whitespace-nowrap text-ink-muted">{d.eta.critical_bill_supplier}</span>
                    <span className="ml-auto font-medium text-ink tabular-nums">
                      {formatVnd(d.eta.critical_bill_amount)}
                    </span>
                    {d.eta.bills_due_on_critical_date > 1 && (
                      <span className="basis-full text-caption text-ink-muted">
                        {tr(
                          `Có ${d.eta.bills_due_on_critical_date} hóa đơn cùng đến hạn ngày này.`,
                          `${d.eta.bills_due_on_critical_date} invoices fall due on this date.`,
                        )}
                      </span>
                    )}
                  </div>
                )}
                <p className="mt-2 text-label text-ink-soft">
                  {tr(
                    'Cần số dư đầu ngày và thứ tự các khoản thu, chi để ước tính phần thiếu hụt vào ngày thanh toán. Dự báo phía trên tính theo tuần.',
                    'Estimating the shortfall on the payment date requires the opening balance that day and the order of receipts and payments. The forecast above is weekly.',
                  )}
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <NextLink
                    label={tr('Xem khả năng có vốn trước hạn', 'Can funds arrive in time?')}
                    onClick={() => open('eta')}
                  />
                  <EvidenceChip id={d.eta.evidence_id} />
                </div>
              </Card>
            )}
          </Columns>
        );
      case 'offers':
        return (
          <Columns
            aside={
              <>
                <PlanCard detail={d} loan={evaluation.offers.find((o) => o.chosen)?.product_name} />
                {d.handoff?.draws_on_existing_limit && (
                  <SideCard title={tr('Hạn mức hiện hữu', 'Existing credit limit')}>
                    <ExistingLimitCheck smeId={smeId} detail={d} />
                  </SideCard>
                )}
                <PurposeCard detail={d} />
                <NextLink label={tr('Mở bản tư vấn', 'Open the advice')} onClick={() => open('draft')} />
              </>
            }
          >
            <VerdictBar evaluation={evaluation} />
            <Card>
              <h2 className="text-display-sm">{tr('Giảm nhu cầu vay', 'Reduce the need to borrow')}</h2>
              <p className="mt-1 mb-5 text-caption text-ink-muted">
                {tr(
                  'Cân nhắc trước khi vay để giảm số tiền cần bổ sung.',
                  'Consider these before borrowing to reduce the amount needed.',
                )}
              </p>
              <ActionList
                actions={evaluation.actions}
                skipped={evaluation.skipped_actions}
                plan={d.plan}
                respond={
                  d.allowed_events.includes('record_partner_response')
                    ? (rule) => <PartnerAnswer smeId={smeId} action={rule} />
                    : undefined
                }
              />
            </Card>
            <Card>
              <TopTwo evaluation={evaluation} fundsDatePassed={d.funds_date_passed && !d.eta.funds_after_response} />
            </Card>
            <Card padding="none">
              <details>
                <summary className="cursor-pointer px-tile py-4 text-title">
                  {tr(
                    `Xem tất cả phương án (${evaluation.offers.length}) và sản phẩm chưa đáp ứng điều kiện`,
                    `View all options (${evaluation.offers.length}) and products that do not yet qualify`,
                  )}
                </summary>
                <div className="px-tile pb-tile">
                  <OfferComparison evaluation={evaluation} />
                </div>
              </details>
            </Card>
          </Columns>
        );
      case 'draft':
        return (
          <ReviewPanel
            smeId={smeId}
            detail={d}
            layout={(draft, actions) => (
              <Columns
                aside={
                  <>
                    {actions}
                    {d.checks.length > 0 && (
                      <SideCard title={tr('Kiểm tra nội dung', 'Content checks')}>
                        <CheckList checks={d.checks} />
                      </SideCard>
                    )}
                    <SideCard title={tr('Lịch sử trạng thái', 'Status history')}>
                      <CaseLog detail={d} />
                    </SideCard>
                  </>
                }
              >
                {draft}
              </Columns>
            )}
          />
        );
      case 'documents':
        return (
          <Columns
            aside={
              <SideCard title={tr('Thông tin doanh nghiệp', 'Business information')}>
                <dl className="divide-y divide-line text-label">
                  {[
                    [tr('Mã hồ sơ', 'Case ID'), summary.sme_id],
                    [tr('Loại hình', 'Business type'), localize(summary.loai_hinh)],
                    [tr('Ngành', 'Sector'), localize(summary.nganh)],
                    [
                      tr('Phạm vi tư vấn', 'Advisory scope'),
                      SCOPE_LABELS[summary.pham_vi_tu_van] ?? summary.pham_vi_tu_van,
                    ],
                    [
                      tr('Hạn thanh toán', 'Payment due'),
                      summary.ngay_chi_trong_yeu ? formatDate(summary.ngay_chi_trong_yeu) : '—',
                    ],
                    ...(d.profile
                      ? [
                          [tr('Ngân hàng chính', 'Main bank'), d.profile.main_bank ?? '—'],
                          [
                            tr('Dư nợ hiện hữu', 'Existing debt'),
                            d.profile.existing_debt == null ? '—' : formatVnd(d.profile.existing_debt),
                          ],
                          [
                            tr('Hạn mức tổng', 'Total limit'),
                            d.profile.total_limit == null ? '—' : formatVnd(d.profile.total_limit),
                          ],
                          [
                            tr('Hạn mức chưa dùng', 'Unused limit'),
                            d.profile.unused_limit == null ? '—' : formatVnd(d.profile.unused_limit),
                          ],
                          [tr('Tài khoản tại', 'Accounts at'), d.profile.banks.join(', ') || '—'],
                          [tr('Dữ liệu đến ngày', 'Data as of'), formatDate(d.profile.data_date)],
                        ]
                      : []),
                  ].map(([k, v]) => (
                    <div key={k} className="py-2.5 first:pt-0 last:pb-0">
                      <dt className="text-caption text-ink-muted">{k}</dt>
                      <dd className="mt-0.5 text-ink">{v}</dd>
                    </div>
                  ))}
                </dl>
              </SideCard>
            }
          >
            <Card>
              <h2 className="mb-4 text-display-sm">{tr('Giấy tờ hồ sơ', 'Case documents')}</h2>
              <DocumentChecklist smeId={smeId} detail={d} />
            </Card>
          </Columns>
        );
      case 'eta':
        return (
          <Columns
            aside={
              <>
                <SideCard title={tr('Giấy tờ cần bổ sung hoặc xác minh', 'Documents to add or verify')}>
                  {d.documents.some((x) => x.status !== 'da_xac_minh') ? (
                    <ul className="space-y-2 text-label">
                      {d.documents
                        .filter((x) => x.status !== 'da_xac_minh')
                        .map((x) => (
                          <li key={x.code} className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 text-ink">{localize(x.name)}</span>
                            <span className="shrink-0 text-caption text-ink-muted">
                              {DOCUMENT_STATUS_LABELS[x.status]}
                              {x.due && tr(` ngày ${formatDate(x.due)}`, `: ${formatDate(x.due)}`)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-label text-ink-muted">
                      {tr('Tất cả giấy tờ đã được xác nhận hợp lệ.', 'All documents have been confirmed valid.')}
                    </p>
                  )}
                  <div className="mt-3">
                    <NextLink label={tr('Mở giấy tờ hồ sơ', 'Open case documents')} onClick={() => open('documents')} />
                  </div>
                </SideCard>
                <NextLink
                  label={tr('Xem điều kiện bàn giao', 'View handoff conditions')}
                  onClick={() => open('handoff')}
                />
              </>
            }
          >
            <Card>
              <EtaSection smeId={smeId} eta={d.eta} detail={d} canRecord={allowed_events.includes('record_eta')} />
            </Card>
          </Columns>
        );
      case 'handoff':
        return (
          <Columns
            aside={
              <>
                <SideCard title={tr('Gói bàn giao gồm', 'Handoff package')}>
                  <ul className="space-y-1.5 text-label text-ink-soft">
                    <li>
                      {tr(
                        'Kết quả rà soát, phương án đề xuất và nhu cầu vốn dự kiến',
                        'Review results, proposed option and projected funding need',
                      )}
                    </li>
                    <li>
                      {tr('Tiến độ tiếp nhận và từng điều kiện bàn giao', 'Intake progress and each handoff condition')}
                    </li>
                    <li>
                      {tr(
                        'Ngày dự kiến tín dụng phản hồi và hạn thanh toán',
                        'Expected credit response date and payment deadline',
                      )}
                    </li>
                    <li>{tr('Trạng thái từng giấy tờ', 'Status of each document')}</li>
                    <li>{tr('Căn cứ của từng số liệu', 'Evidence for each figure')}</li>
                  </ul>
                </SideCard>
                <SideCard title={tr('Bản tư vấn đã gửi', 'Advice sent')}>
                  {d.customer_advice ? (
                    <p className="text-label text-ink-soft">
                      {tr('Bản', 'Version')} {d.customer_advice.version}
                      {(() => {
                        const sent = [...d.lifecycle].reverse().find((s) => s.state === 'da_gui');
                        return sent
                          ? tr(` · Gửi lúc ${formatDateTime(sent.at)}`, ` · Sent ${formatDateTime(sent.at)}`)
                          : '';
                      })()}. {OUTCOME_LABELS[d.customer_advice.outcome] ?? d.customer_advice.outcome}.
                    </p>
                  ) : (
                    <p className="text-label text-ink-muted">{tr('Chưa gửi bản tư vấn.', 'No advice sent yet.')}</p>
                  )}
                </SideCard>
                <SideCard title={tr('Lịch sử trạng thái', 'Status history')}>
                  <CaseLog detail={d} />
                </SideCard>
              </>
            }
          >
            <Card>
              <h2 className="text-display-sm">{tr('Tiến độ tiếp nhận', 'Intake progress')}</h2>
              <div className="mt-4">
                <LevelSteps level={d.handoff.level} />
              </div>
            </Card>
            <Card>
              <HandoffSection smeId={smeId} handoff={d.handoff} detail={d} onOpen={open} />
            </Card>
          </Columns>
        );
      case 'audit':
        return (
          <Columns>
            <Card>
              <AuditLog smeId={smeId} />
            </Card>
          </Columns>
        );
    }
  })();

  return (
    <div>
      {subHeader}
      <div ref={page} className="mx-auto max-w-7xl px-4 pt-gutter pb-24 sm:px-6 lg:px-page">
        {body}
      </div>

      {/* The assistant, for the RM's own questions: opened from the end of the case's tab row, a window over the
          page that the RM moves and resizes. The draft is not here: it is on the page, by the verdict. It sits under
          the evidence drawer's backdrop (z-40), so a figure opened from it covers it. */}
      {canAsk && computed && aiOpen && (
        <ChatWindow
          label={tr('Trợ lý AI', 'AI assistant')}
          title={
            <>
              <SparkIcon />
              {tr('Trợ lý AI', 'AI assistant')}
            </>
          }
          onClose={() => setAiOpen(false)}
        >
          <AssistantPanel key={smeId} smeId={smeId} conversation={conversation} />
        </ChatWindow>
      )}

      {/* Selected figures, text or an earlier answer go with the next question to the assistant. */}
      {canAsk && computed && (
        <SelectionAsk
          smeId={smeId}
          within={page}
          onAdd={() => {
            setAiOpen(true);
          }}
        />
      )}
      <EvidenceDrawer smeId={smeId} />
    </div>
  );
}

/** A view's main column and, from xl, a narrow column beside it. */
function Columns({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <div className={cx('grid grid-cols-1 items-start gap-gutter', aside ? 'xl:grid-cols-[minmax(0,1fr)_20rem]' : null)}>
      <div className="min-w-0 space-y-gutter">{children}</div>
      {aside ? <aside className="min-w-0 space-y-gutter">{aside}</aside> : null}
    </div>
  );
}

function SideCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h3 className="section-title mb-4">{title}</h3>
      {children}
    </Card>
  );
}

/** A move to another view, as a link at the foot of a column or card. Filled buttons are kept for actions that
 * change the case, such as approving or recording, so the one black button on a screen is the one that acts. */
function NextLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-1 text-label font-medium text-brand underline-offset-4 hover:underline"
    >
      {label} →
    </button>
  );
}

/** DR-10 as the D record logged it: each full block's net, spike weeks cut to the median, and what the pair means. */
function StructureCard({ structure: s }: { structure: StructureView }) {
  return (
    <SideCard title={tr(`Dòng tiền theo từng kỳ ${s.block_weeks} tuần`, `Cash flow by ${s.block_weeks}-week period`)}>
      <p className="text-caption text-ink-muted">
        {tr(
          `Tuần chi đột biến là tuần chi trên ${s.spike_multiple} lần mức thường gặp (${formatVnd(s.median_outflow)}) và được tính bằng mức thường gặp.`,
          `A spike week is one whose outflow exceeds ${s.spike_multiple} times the typical level (${formatVnd(s.median_outflow)}); it is counted at the typical level.`,
        )}{' '}
        {s.spike_weeks.length > 0
          ? tr(
              `Tuần chi đột biến: ${s.spike_weeks.join(', ')}.`,
              `Spike ${s.spike_weeks.length === 1 ? 'week' : 'weeks'}: ${s.spike_weeks.join(', ')}.`,
            )
          : tr('Không có tuần chi đột biến.', 'No spike weeks.')}
      </p>
      <ul className="mt-3 divide-y divide-line text-label">
        {s.blocks.map((b) => (
          // A short block shows in rose text alone: the chart and the KPI already shade the shortfall.
          <li key={b.from_week} className="flex justify-between gap-3 py-1.5">
            <span className="text-ink-soft">
              {tr('Tuần', 'Weeks')} {b.from_week}–{b.to_week}
            </span>
            <span className={cx('font-medium tabular-nums', b.net < 0 ? 'text-rose-ink' : 'text-ink')}>
              {formatVnd(b.net)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-label text-ink-soft">
        {!s.triggered
          ? terms.nhan_xet_dong_tien.khong_co_hai_giai_doan
          : s.repayment_source_proven
            ? terms.nhan_xet_dong_tien.co_nguon_tra_no
            : terms.nhan_xet_dong_tien.chua_co_nguon_tra_no}
      </p>
      <div className="mt-3">
        <EvidenceChip id={s.evidence_id} />
      </div>
    </SideCard>
  );
}

/** DR-08 (H03): the main plan, an agreed non-credit action that covers the need, else the D rules' loan. */
function PlanCard({ detail: { plan }, loan }: { detail: CaseDetail; loan?: string }) {
  if (!plan) return null;
  const name = plan.main_plan === 'khoan_vay' ? loan && localize(loan) : plan.action && ACTION_LABELS[plan.action];
  return (
    <SideCard title={tr('Phương án đề xuất', 'Proposed option')}>
      <p className="text-title text-ink">{name || (PLAN_LABELS[plan.main_plan] ?? plan.main_plan)}</p>
      <p className="mt-1 text-label text-ink-soft">
        {plan.main_plan === 'phi_tin_dung'
          ? terms.nhan_xet_ke_hoach.doi_tac_da_dong_y
          : plan.responses.length > 0
            ? terms.nhan_xet_ke_hoach.cho_doi_tac
            : terms.nhan_xet_ke_hoach.khong_can_doi_tac}
      </p>
      <div className="mt-3">
        <EvidenceChip id={plan.evidence_id} />
      </div>
    </SideCard>
  );
}

/** DR-14: what the loan pays for, the critical bill H01 names, beside the debt the customer already owes. */
function PurposeCard({ detail: { eta, profile } }: { detail: CaseDetail }) {
  if (!eta?.critical_bill || eta.critical_bill_amount == null) return null;
  return (
    <SideCard title={tr('Mục đích sử dụng vốn vay', 'Use of loan funds')}>
      <dl className="divide-y divide-line text-label">
        {[
          [
            tr('Hóa đơn cần thanh toán', 'Invoice to be paid'),
            // One id to a line, so neither breaks at its hyphens.
            <>
              <span className="block whitespace-nowrap">{eta.critical_bill}</span>
              {eta.critical_bill_supplier && (
                <span className="block whitespace-nowrap text-caption text-ink-muted">
                  {eta.critical_bill_supplier}
                </span>
              )}
            </>,
          ],
          [tr('Số tiền còn phải trả', 'Amount still owed'), formatVnd(eta.critical_bill_amount)],
          [tr('Hạn thanh toán', 'Payment due'), eta.deadline ? formatDate(eta.deadline) : '—'],
          ...(profile?.existing_debt != null
            ? [
                [
                  `${tr('Dư nợ hiện hữu', 'Existing debt')}${profile.main_bank ? ` (${profile.main_bank})` : ''}`,
                  formatVnd(profile.existing_debt),
                ],
              ]
            : []),
        ].map(([k, v]) => (
          <div key={k as string} className="py-2 first:pt-0 last:pb-0">
            <dt className="text-caption text-ink-muted">{k}</dt>
            <dd className="mt-0.5 text-ink tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-caption text-ink-muted">
        {tr(
          'Vốn vay chỉ dùng cho khoản chi gây thiếu hụt, không dùng để trả dư nợ hiện hữu.',
          'Loan funds are used only for the payment causing the shortfall, not to repay existing debt.',
        )}
      </p>
      <div className="mt-3">
        <EvidenceChip id={eta.evidence_id} />
      </div>
    </SideCard>
  );
}

// The case page's navigation: single views, and groups that open a menu of their views.
const NAV: ReadonlyArray<CaseView | readonly [string, readonly CaseView[]]> = [
  'dashboard',
  [tr('Phân tích', 'Analysis'), ['cash', 'offers']],
  'draft',
  'documents',
  [tr('Theo dõi và bàn giao', 'Tracking & handoff'), ['eta', 'handoff']],
  'audit',
];

const VIEW_HINTS: Partial<Record<CaseView, string>> = {
  cash: tr('Số dư dự kiến theo tuần và mức dự phòng', 'Projected weekly balance and cash buffer'),
  offers: tr('So sánh phương án vốn và cách giảm nhu cầu vay', 'Compare funding options and ways to borrow less'),
  eta: tr('Ngày dự kiến tín dụng phản hồi và ngày có vốn', 'Expected credit response and funding dates'),
  handoff: tr('Ba điều kiện để bàn giao hồ sơ thẩm định', 'Three conditions for handoff to appraisal'),
};

function CaseNav({
  view,
  onOpen,
  detail,
  onAsk,
}: {
  view: CaseView;
  onOpen: (v: CaseView) => void;
  detail: CaseDetail;
  /** Opens the assistant; absent when the API does not let this user ask. */
  onAsk?: () => void;
}) {
  const [menu, setMenu] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: MouseEvent) => {
      if (!nav.current?.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 xl:flex-nowrap">
      <nav
        ref={nav}
        aria-label={tr('Hồ sơ', 'Case')}
        className="tabs-bar min-w-0 flex-1 xl:flex-none xl:shrink-0 xl:flex-nowrap"
      >
        {NAV.map((entry) => {
          if (typeof entry === 'string') {
            return (
              <button
                key={entry}
                type="button"
                aria-current={view === entry ? 'page' : undefined}
                onClick={() => onOpen(entry)}
                className="tab-item"
              >
                {VIEW_LABELS[entry]}
              </button>
            );
          }
          const [label, views] = entry;
          const inside = views.includes(view);
          return (
            <div key={label} className="relative">
              <button
                type="button"
                aria-current={inside ? 'page' : undefined}
                aria-expanded={menu === label}
                aria-haspopup="menu"
                onClick={() => setMenu(menu === label ? null : label)}
                className="tab-item"
              >
                {label}
                <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor">
                  <path d="M3 4.5l3 3 3-3" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {menu === label && (
                <div
                  role="menu"
                  className="absolute top-full left-0 z-40 mt-1.5 w-72 rounded-tile bg-paper p-1.5 shadow-float"
                >
                  {views.map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(null);
                        onOpen(v);
                      }}
                      className={cx(
                        'block w-full rounded-control px-3 py-2 text-left hover:bg-sand',
                        v === view && 'bg-sand',
                      )}
                    >
                      <span className="block text-label font-medium text-ink">{VIEW_LABELS[v]}</span>
                      <span className="block text-caption text-ink-muted">{VIEW_HINTS[v]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 pb-2 xl:flex-1 xl:flex-nowrap xl:justify-end xl:pb-0">
        <NextTask detail={detail} onOpen={onOpen} />
        {onAsk && (
          <button
            type="button"
            onClick={onAsk}
            title={tr('Hỏi trợ lý AI về hồ sơ này', 'Ask the AI assistant about this case')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-label text-ink-soft hover:text-ink"
          >
            <SparkIcon />
            {tr('Hỏi về hồ sơ', 'Ask about case')}
          </button>
        )}
      </div>
    </div>
  );
}

/** The case's next task as the header's one coloured button, at the end of the tab row. It takes the bank blue,
 * not the black of the buttons that change the case, because it only takes the RM to where the task is done; the
 * tabs keep their width and this truncates. The API lists the tasks in the order they should be done. */
function NextTask({ detail, onOpen }: { detail: CaseDetail; onOpen: (v: CaseView) => void }) {
  const next = detail.tasks[0];
  if (!next) return null;
  const view = TASK_VIEWS[next.kind];
  const text = next.text
    ? localize(next.text)
    : `${TASK_LABELS[next.kind] ?? next.kind}${next.item_name ? ` · ${localize(next.item_name)}` : ''}`;
  return (
    <button
      type="button"
      disabled={!view}
      onClick={() => view && onOpen(view)}
      title={text}
      className="inline-flex h-control-sm min-w-0 max-w-md items-center gap-2 whitespace-nowrap rounded-control bg-brand px-3.5 text-caption text-paper transition-colors hover:bg-brand-hover disabled:opacity-40"
    >
      <span className="shrink-0 text-paper/75">{tr('Việc cần làm', 'Next task')}</span>
      <span className="min-w-0 truncate font-medium">{text}</span>
      <span aria-hidden="true">→</span>
    </button>
  );
}

function SparkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-brand" fill="currentColor">
      <path d="M8 1.5l1.4 3.6 3.6 1.4-3.6 1.4L8 11.5 6.6 7.9 3 6.5l3.6-1.4L8 1.5zM12.5 10.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4z" />
    </svg>
  );
}

/** Consent the customer gave the RM outside the system, on paper or by phone; the RM names the channel (DQ-10).
 * Compact, it is the form alone, for the general dashboard's "open a case" card, and calls onDone once recorded. */
export function ConsentCard({
  smeId,
  compact = false,
  onDone,
}: {
  smeId: string;
  compact?: boolean;
  onDone?: () => void;
}) {
  const [cic, setCic] = useState(false);
  const [customerData, setCustomerData] = useState(false);
  const [taxInvoice, setTaxInvoice] = useState(false);
  const [channel, setChannel] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const path = { path: { sme_id: smeId } };
  // Refresh on failure too: a refused event is in the audit log, and a model outage leaves the case computed.
  const consent = useMutation({
    ...recordConsentMutation(),
    onSettled: (data) => refreshCase(queryClient, smeId, data),
    onSuccess: () => onDone?.(),
  });

  const option = `${cardClass({ tone: 'oat', padding: 'none' })} flex cursor-pointer items-center gap-3 px-4 py-3.5 text-label text-ink transition-shadow hover:bg-paper hover:shadow-raised has-checked:bg-paper has-checked:shadow-tile`;

  const form = (
    <>
      <div className={cx('grid gap-2.5', compact ? 'mt-4' : 'mt-6 sm:grid-cols-2')}>
        <label className={option}>
          <input
            type="checkbox"
            checked={cic}
            onChange={(e) => setCic(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>{tr('Tra cứu thông tin tín dụng tại CIC', 'Credit information check at CIC')}</span>
        </label>
        <label className={option}>
          <input
            type="checkbox"
            checked={customerData}
            onChange={(e) => setCustomerData(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>
            {tr(
              'Sử dụng dữ liệu tài khoản, công nợ và hóa đơn',
              'Use of account, receivables/payables and invoice data',
            )}
          </span>
        </label>
        <label className={option}>
          <input
            type="checkbox"
            checked={taxInvoice}
            onChange={(e) => setTaxInvoice(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>{tr('Tờ khai thuế và hóa đơn điện tử (tùy chọn)', 'Tax returns and e-invoices (optional)')}</span>
        </label>
      </div>
      <fieldset className="mt-5 flex flex-wrap items-center gap-2">
        <legend className="eyebrow mb-2">{tr('Kênh xác nhận', 'Confirmation channel')}</legend>
        {Object.entries(CHANNEL_LABELS).map(([id, label]) => (
          <label key={id} className={`${option} py-2.5`}>
            <input
              type="radio"
              name="channel"
              checked={channel === id}
              onChange={() => setChannel(id)}
              className="h-4 w-4 accent-ink"
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <Button
        variant="primary"
        size="lg"
        disabled={!cic || !customerData || !channel || consent.isPending}
        onClick={() =>
          consent.mutate({ ...path, body: { cic, customer_data: customerData, tax_invoice: taxInvoice, channel } })
        }
        className={compact ? 'mt-5 w-full' : 'mt-6'}
      >
        {consent.isPending
          ? tr('Đang phân tích dòng tiền…', 'Analysing cash flow…')
          : tr('Ghi nhận và phân tích', 'Record and analyse')}
      </Button>
      {consent.isError && <p className="mt-3 text-label text-rose-ink">{localize(errorText(consent.error))}</p>}
    </>
  );
  if (compact) return form;
  return (
    <Card padding="lg">
      <p className="eyebrow">{tr('Bước 1 · Chấp thuận sử dụng dữ liệu', 'Step 1 · Consent to use data')}</p>
      <h2 className="mt-3 text-display-sm">
        {tr('Ghi nhận chấp thuận của khách hàng', "Record the customer's consent")}
      </h2>
      <p className="mt-2 text-label text-ink-muted">
        {tr(
          'Ghi nhận chấp thuận khách đã xác nhận qua văn bản hoặc điện thoại. Khách có tài khoản cũng có thể xác nhận trên cổng doanh nghiệp.',
          'Record consent the customer has confirmed in writing or by phone. Customers with an account can also confirm it on the business portal.',
        )}
      </p>
      {form}
    </Card>
  );
}

function Vnd({ value }: { value: number }) {
  return (
    <span className="amount">
      {formatAmount(value)}
      <span className="amount-unit">₫</span>
    </span>
  );
}

/** The four figures of C02 to C04 as one card of four cells, each opening its evidence. Only a shortfall turns
 * rose; the label is plain text and the evidence code is in each cell's tooltip, so the strip reads as figures. */
function KpiCards({ cash }: { cash: CashView }) {
  const open = useUi((s) => s.openEvidence);
  const kpis = [
    {
      label: terms.chi_so_dong_tien.thieu_hut_lon_nhat.ten,
      figure: <Vnd value={cash.factual_deficit} />,
      note:
        cash.factual_deficit === 0
          ? tr('Không có thiếu hụt dự kiến', 'No projected shortfall')
          : terms.chi_so_dong_tien.thieu_hut_lon_nhat.mo_ta,
      ev: cash.evidence.C02,
      alert: cash.factual_deficit > 0,
    },
    {
      label: terms.chi_so_dong_tien.muc_du_phong.ten,
      figure: <Vnd value={cash.buffer} />,
      note: terms.chi_so_dong_tien.muc_du_phong.mo_ta,
      ev: cash.evidence.C03,
      alert: false,
    },
    {
      label: terms.chi_so_dong_tien.nhu_cau_von.ten,
      figure: <Vnd value={cash.need} />,
      note: terms.chi_so_dong_tien.nhu_cau_von.mo_ta,
      ev: cash.evidence.C04,
      alert: false,
    },
    {
      label: terms.chi_so_dong_tien.bat_dau_thieu_tien.ten,
      figure: cash.first_negative_week
        ? tr(`Tuần ${cash.first_negative_week}`, `Week ${cash.first_negative_week}`)
        : tr('Không có', 'None'),
      note: tr(
        `${cash.negative_weeks} tuần có số dư âm · Thấp nhất ở tuần ${cash.lowest_week}`,
        `${cash.negative_weeks} ${cash.negative_weeks === 1 ? 'week' : 'weeks'} below zero · Lowest in week ${cash.lowest_week}`,
      ),
      ev: cash.evidence.C02,
      alert: false,
    },
  ] as const;

  // Four across only when the card is wide enough for a ten-digit amount in each cell; else two by two. The
  // hairlines between cells are the card's own colour showing through a 1px gap.
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-tile bg-line shadow-tile @lg:grid-cols-2 @[60rem]:grid-cols-4">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            title={k.ev ? tr(`Căn cứ: ${k.ev}`, `Evidence: ${k.ev}`) : undefined}
            onClick={() => k.ev && open(k.ev)}
            className="@container flex flex-col bg-paper p-tile text-left transition-colors hover:bg-paper-sunken"
          >
            <span className="text-caption text-ink-muted">{k.label}</span>
            <span
              className={cx(
                'mt-1.5 block whitespace-nowrap text-display-sm @[14rem]:text-display-md',
                k.alert ? 'text-rose-ink' : 'text-ink',
              )}
            >
              {k.figure}
            </span>
            <span className="mt-1 block text-caption text-ink-muted">{k.note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
function CashChart({ cash, deferral }: { cash: CashView; deferral?: ActionView }) {
  // N01's own balance line (C01 with the bill moved), drawn beside the forecast; nothing is computed here.
  const after = deferral?.balances_after;
  const data = after ? cash.weeks.map((w, i) => ({ ...w, after: after[i] })) : cash.weeks;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-display-sm">
          {tr('Số dư dự kiến cuối tuần · 26 tuần', 'Projected week-end balance · 26 weeks')}
        </h2>
        <p className="flex flex-wrap gap-4 text-caption text-ink-muted">
          <Legend color={CHART_COLORS.balance}>{tr('Số dư dự kiến', 'Projected balance')}</Legend>
          <Legend color={CHART_COLORS.buffer} dashed>
            {tr('Mức dự phòng tiền mặt', 'Cash buffer')} {shortVnd(cash.buffer)}
          </Legend>
          <Legend color={CHART_COLORS.zero}>{tr('Số dư bằng 0', 'Zero balance')}</Legend>
          {after && deferral?.to_date && (
            <Legend color={CHART_COLORS.deferral} dashed>
              {tr('Nếu nhà cung cấp gia hạn đến', 'If the supplier extends to')} {formatDate(deferral.to_date)}
            </Legend>
          )}
          {cash.negative_stretches.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-ink/15" /> {tr('Giai đoạn số dư âm', 'Negative balance')}
            </span>
          )}
        </p>
      </div>
      <div className="mt-6 h-72 sm:h-80">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 16, right: 20, left: 8 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            {/* Numeric so a one-week stretch still gets a band, half a week either side of its point. */}
            <XAxis
              dataKey="week"
              type="number"
              domain={['dataMin - 0.5', 'dataMax + 0.5']}
              ticks={cash.weeks.map((w) => w.week)}
              tickFormatter={(w) => tr(`T${w}`, `W${w}`)}
              fontSize={11}
              tick={{ fill: CHART_COLORS.axisText }}
              axisLine={{ stroke: CHART_COLORS.grid }}
              tickLine={false}
            />
            <YAxis
              // Room under the lowest point for its label, clear of the week labels.
              padding={{ bottom: 24 }}
              tickFormatter={shortVnd}
              fontSize={11}
              width={70}
              tick={{ fill: CHART_COLORS.axisText }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => formatVnd(Number(value))}
              labelFormatter={(w) => tr(`Tuần ${w}`, `Week ${w}`)}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid var(--color-line)',
                background: 'var(--color-paper-raised)',
                boxShadow: 'var(--shadow-float)',
                fontSize: 12,
              }}
            />
            {cash.negative_stretches.map((s) => (
              <ReferenceArea
                key={s.from_week}
                x1={s.from_week - 0.5}
                x2={s.to_week + 0.5}
                ifOverflow="hidden"
                fill={CHART_COLORS.deficitFill}
                fillOpacity={1}
              />
            ))}
            <ReferenceLine y={0} stroke={CHART_COLORS.zero} />
            <ReferenceLine y={cash.buffer} stroke={CHART_COLORS.buffer} strokeDasharray="6 4" />
            <ReferenceDot
              x={cash.lowest_week}
              y={cash.lowest}
              r={4}
              fill={CHART_COLORS.balance}
              stroke="none"
              label={{
                value: tr(
                  `Số dư thấp nhất · Tuần ${cash.lowest_week} · ${shortVnd(cash.lowest)}`,
                  `Lowest balance · Week ${cash.lowest_week} · ${shortVnd(cash.lowest)}`,
                ),
                // Beside the dot when it sits at either end of the chart, so the label never runs off its edge.
                position: cash.lowest_week > cash.weeks.length - 4 ? 'left' : cash.lowest_week < 4 ? 'right' : 'bottom',
                fontSize: 11,
                fill: CHART_COLORS.axisText,
              }}
            />
            {after && (
              <Line
                dataKey="after"
                name={tr('Nếu nhà cung cấp gia hạn', 'If the supplier extends')}
                stroke={CHART_COLORS.deferral}
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              dataKey="balance"
              name={tr('Số dư dự kiến', 'Projected balance')}
              stroke={CHART_COLORS.balance}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <NegativeStretches cash={cash} />
    </>
  );
}

function Legend({ color, dashed = false, children }: { color: string; dashed?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="w-4 border-t-2" style={{ borderColor: color, borderTopStyle: dashed ? 'dashed' : 'solid' }} />
      {children}
    </span>
  );
}

// Each run of negative weeks exactly as rule C02 reports it; the client only looks up the week dates.
function NegativeStretches({ cash }: { cash: CashView }) {
  const open = useUi((s) => s.openEvidence);
  if (cash.negative_stretches.length === 0) return null;
  const weekOf = (n: number) => cash.weeks.find((w) => w.week === n);
  return (
    <div className="mt-6">
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-label font-medium text-ink">
          {tr('Giai đoạn số dư âm', 'Negative balance periods')} ({cash.negative_stretches.length})
        </h3>
        <button
          type="button"
          title={cash.evidence.C02}
          onClick={() => cash.evidence.C02 && open(cash.evidence.C02)}
          className="text-caption text-ink-muted hover:text-brand"
        >
          {tr('Xem căn cứ', 'View evidence')}
        </button>
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {cash.negative_stretches.map((s) => {
          const from = weekOf(s.from_week);
          const to = weekOf(s.to_week);
          return (
            <li
              key={s.from_week}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-control bg-paper-sunken px-3.5 py-3"
            >
              <span className="tabular-nums text-ink-soft">
                {tr('Từ', 'From')}{' '}
                <span className="fig">
                  {tr('tuần', 'week')} {s.from_week}
                </span>
                {from && <span className="text-ink-muted"> ({formatDate(from.start)})</span>} {tr('đến', 'to')}{' '}
                {s.open_at_end ? (
                  <span className="font-medium text-rose-ink">{tr('hết kỳ dự báo', 'the end of the forecast')}</span>
                ) : (
                  <>
                    <span className="fig">
                      {tr('tuần', 'week')} {s.to_week}
                    </span>
                    {to && <span className="text-ink-muted"> ({formatDate(to.end)})</span>}
                  </>
                )}
              </span>
              <span className="font-medium text-rose-ink tabular-nums">
                {tr('Số dư thấp nhất', 'Lowest balance')} {formatVnd(s.lowest)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
