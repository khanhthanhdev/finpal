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
import { errorText, refreshCase } from '../caseCache';
import { AssistantPanel } from '../components/AssistantPanel';
import { AuditLog } from '../components/AuditLog';
import {
  CaseFacts,
  CaseLog,
  type CaseView,
  DocumentChecklist,
  EtaSection,
  EvidenceChip,
  ExistingLimitCheck,
  HandoffSection,
  LevelSteps,
  LifecycleBar,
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
import {
  CHANNEL_LABELS,
  DOCUMENT_STATUS_LABELS,
  formatAmount,
  formatDate,
  formatVnd,
  LEVEL_LABELS,
  OUTCOME_LABELS,
  PLAN_LABELS,
  STATE_LABELS,
  shortVnd,
  TASK_LABELS,
} from '../format';
import { useUi } from '../store';
import { CHART_COLORS, STATE_DOTS, STATE_TONES } from '../tokens';
import { Badge, badgeClass } from '../ui/Badge';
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
      <div className="mx-auto max-w-6xl px-4 py-10 text-label text-ink-muted sm:px-6 lg:px-page">Đang tải hồ sơ…</div>
    );
  }
  if (detail.isError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-label text-rose-ink sm:px-6 lg:px-page">
        {errorText(detail.error)}
      </div>
    );
  }

  const { summary, state, allowed_events, cash, evaluation, conversation } = detail.data;
  // The assistant exists only while the API allows this user to ask.
  const canAsk = allowed_events.includes('ask');
  const computed = Boolean(cash && evaluation);
  const stateTone = STATE_TONES[state] ?? 'neutral';

  const staff = me.role !== 'khach_hang';
  const meta = [
    summary.loai_hinh,
    summary.nganh,
    `Chi trọng yếu ${summary.ngay_chi_trong_yeu ? formatDate(summary.ngay_chi_trong_yeu) : 'không có'}`,
    ...(detail.data.profile ? [`Dữ liệu chốt ${formatDate(detail.data.profile.data_date)}`] : []),
  ].join(' · ');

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
                    Hồ sơ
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
          <div className="flex flex-wrap items-center gap-2 2xl:shrink-0 2xl:flex-nowrap">
            {staff ? (
              <>
                <Badge>{summary.pham_vi_tu_van === 'chi_vpbank' ? 'Chỉ VPBank' : 'Thị trường'}</Badge>
                {computed && <Badge tone="ok">{LEVEL_LABELS[detail.data.level] ?? detail.data.level}</Badge>}
                {detail.data.eta?.deadline && (
                  <Badge tone="danger" title="Số ngày tính từ ngày chốt dữ liệu (H01)">
                    Hạn chi {formatDate(detail.data.eta.deadline)}
                    {detail.data.eta.days_to_deadline != null && ` · còn ${detail.data.eta.days_to_deadline} ngày`}
                  </Badge>
                )}
                <Badge tone={stateTone} dot={STATE_DOTS[state] ?? 'bg-ink-faint'}>
                  {STATE_LABELS[state] ?? state}
                </Badge>
              </>
            ) : (
              // Customers see two plain states, not the internal workflow.
              <Badge tone={state === 'da_gui' ? 'ok' : state === 'da_thu_hoi' ? 'danger' : 'warn'} dot>
                {state === 'da_gui' ? 'Đã có khuyến nghị' : state === 'da_thu_hoi' ? 'Đã thu hồi đồng ý' : 'Đang xử lý'}
              </Badge>
            )}
          </div>
        </div>
        {staff && computed && <CaseNav view={view} onOpen={open} detail={d} />}
      </div>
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
              <p className="text-label font-medium text-rose-ink">Khách hàng đã thu hồi đồng ý dùng dữ liệu.</p>
              <p className="mt-1 text-label text-ink-muted">
                Hồ sơ dừng: kết quả phân tích và khuyến nghị không còn hiển thị, nhật ký giữ nguyên. Chỉ khi khách đồng
                ý lại thì engine mới chạy lại.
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
                <SideCard title="Tình trạng hồ sơ">
                  <CaseFacts detail={d} />
                  <div className="mt-4 grid gap-2">
                    <Button variant="outline" onClick={() => open('offers')}>
                      Xem phương án vốn
                    </Button>
                    <Button variant="outline" onClick={() => open('handoff')}>
                      Kiểm điều kiện bàn giao
                    </Button>
                  </div>
                </SideCard>
                <SideCard title="Tiến độ hồ sơ">
                  <dl className="divide-y divide-line text-label">
                    {[
                      ['Chứng từ đã xác minh', `${d.document_counts.da_xac_minh ?? 0}/${d.documents.length}`],
                      ['Điều kiện bàn giao đạt', `${d.handoff.conditions_met}/3`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                        <dt className="text-ink-soft">{k}</dt>
                        <dd className="font-medium text-ink tabular-nums">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </SideCard>
                <SideCard title="Nhật ký hồ sơ">
                  <CaseLog detail={d} />
                </SideCard>
              </>
            }
          >
            <VerdictBar evaluation={evaluation} />
            <KpiCards cash={cash} />
            <Card>
              <LifecycleBar detail={d} />
            </Card>
            <Card>
              <TaskList detail={d} onOpen={open} />
            </Card>
            <Card>
              <Rereviews detail={d} />
            </Card>
          </Columns>
        );
      case 'cash':
        return (
          <Columns
            aside={
              <>
                {/* D02 pauses lending: the next step is operating advice in the draft, not the financing options. */}
                {evaluation.decision.rule_id === 'D02' ? (
                  <NextCard detail={d} label="Soạn tư vấn vận hành" onClick={() => open('draft')} />
                ) : (
                  <NextCard detail={d} label="Xem phương án vốn" onClick={() => open('offers')} />
                )}
                <StructureCard structure={evaluation.structure} />
                <SideCard title="Điểm chưa chắc">
                  {d.uncertainties.length > 0 ? (
                    <ul className="list-disc space-y-1.5 pl-4 text-label text-ink-soft">
                      {d.uncertainties.map((u) => (
                        <li key={u.text}>{u.text}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-label text-ink-muted">Không còn điểm nào chờ RM xác minh.</p>
                  )}
                </SideCard>
              </>
            }
          >
            <KpiCards cash={cash} />
            <Card>
              <CashChart cash={cash} deferral={evaluation.actions.find((a) => a.rule_id === 'N01')} />
            </Card>
            {summary.ngay_chi_trong_yeu && (
              <Card>
                <h3 className="text-title">Tại hạn chi {formatDate(summary.ngay_chi_trong_yeu)}: chờ xác minh</h3>
                {d.eta.critical_bill && d.eta.critical_bill_amount != null && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-paper-sunken px-3.5 py-2.5 text-label">
                    <span className="text-ink-muted">Nghĩa vụ trọng yếu</span>
                    <span className="font-mono text-ink">{d.eta.critical_bill}</span>
                    <span className="text-ink-muted">{d.eta.critical_bill_supplier}</span>
                    <span className="font-medium text-ink tabular-nums">{formatVnd(d.eta.critical_bill_amount)}</span>
                    {d.eta.bills_due_on_critical_date > 1 && (
                      <span className="text-caption text-ink-muted">
                        lớn nhất trong {d.eta.bills_due_on_critical_date} hóa đơn đến hạn ngày này
                      </span>
                    )}
                    <span className="ml-auto">
                      <EvidenceChip id={d.eta.evidence_id} />
                    </span>
                  </div>
                )}
                <p className="mt-2 text-label text-ink-soft">
                  Số thiếu tại đúng ngày chi chưa tính được, vì còn thiếu tiền khả dụng đầu ngày và thứ tự thu chi trong
                  ngày. Kết quả theo tuần ở trên và kết quả tại hạn chi được báo riêng, không gộp.
                </p>
                <Button variant="outline" onClick={() => open('eta')} className="mt-4">
                  Xem việc cần xác minh
                </Button>
              </Card>
            )}
          </Columns>
        );
      case 'offers':
        return (
          <Columns
            aside={
              <>
                <NextCard detail={d} label="Mở bản tư vấn" onClick={() => open('draft')} />
                <PlanCard detail={d} />
                {d.handoff?.draws_on_existing_limit && (
                  <SideCard title="Hạn mức hiện hữu">
                    <ExistingLimitCheck smeId={smeId} detail={d} />
                  </SideCard>
                )}
                <PurposeCard detail={d} />
              </>
            }
          >
            <VerdictBar evaluation={evaluation} />
            <Card>
              <h2 className="text-display-sm">Biện pháp không cần vay</h2>
              <p className="mt-1 mb-5 text-caption text-ink-muted">Làm trước khi vay để giảm nhu cầu vốn.</p>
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
              <TopTwo evaluation={evaluation} />
            </Card>
            <Card padding="none">
              <details>
                <summary className="cursor-pointer px-tile py-4 text-title">
                  Tất cả phương án ({evaluation.offers.length}) và sản phẩm chưa đủ điều kiện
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
                      <SideCard title="Kiểm tra tự động">
                        <CheckList checks={d.checks} />
                      </SideCard>
                    )}
                    <SideCard title="Nhật ký">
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
              <SideCard title="Thông tin doanh nghiệp">
                <dl className="divide-y divide-line text-label">
                  {[
                    ['Mã hồ sơ', summary.sme_id],
                    ['Loại hình', summary.loai_hinh],
                    ['Ngành', summary.nganh],
                    ['Phạm vi', summary.pham_vi_tu_van === 'chi_vpbank' ? 'Chỉ VPBank' : 'Thị trường'],
                    ['Ngày chi trọng yếu', summary.ngay_chi_trong_yeu ? formatDate(summary.ngay_chi_trong_yeu) : '—'],
                    ...(d.profile
                      ? [
                          ['Ngân hàng chính', d.profile.main_bank ?? '—'],
                          [
                            'Dư nợ hiện hữu',
                            d.profile.existing_debt == null ? '—' : formatVnd(d.profile.existing_debt),
                          ],
                          ['Hạn mức tổng', d.profile.total_limit == null ? '—' : formatVnd(d.profile.total_limit)],
                          [
                            'Hạn mức chưa dùng',
                            d.profile.unused_limit == null ? '—' : formatVnd(d.profile.unused_limit),
                          ],
                          ['Tài khoản tại', d.profile.banks.join(', ') || '—'],
                          ['Dữ liệu chốt', formatDate(d.profile.data_date)],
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
              <h2 className="mb-4 text-display-sm">Tài liệu của hồ sơ</h2>
              <DocumentChecklist smeId={smeId} detail={d} />
            </Card>
          </Columns>
        );
      case 'eta':
        return (
          <Columns
            aside={
              <>
                <SideCard title="Chờ xác minh">
                  {d.documents.some((x) => x.status === 'cho_xac_minh' || x.status === 'hen_nop') ? (
                    <ul className="space-y-2 text-label">
                      {d.documents
                        .filter((x) => x.status === 'cho_xac_minh' || x.status === 'hen_nop')
                        .map((x) => (
                          <li key={x.code} className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 text-ink">{x.name}</span>
                            <span className="shrink-0 text-caption text-ink-muted">
                              {DOCUMENT_STATUS_LABELS[x.status]}
                              {x.due && ` · ${formatDate(x.due)}`}
                            </span>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-label text-ink-muted">Không có giấy tờ nào đang chờ xác minh.</p>
                  )}
                </SideCard>
                <SideCard title="Tình trạng hồ sơ">
                  <CaseFacts detail={d} />
                  <Button variant="outline" onClick={() => open('documents')} className="mt-4 w-full">
                    Mở tài liệu hồ sơ
                  </Button>
                </SideCard>
                <Button variant="primary" size="lg" onClick={() => open('handoff')} className="w-full">
                  Kiểm điều kiện bàn giao
                </Button>
              </>
            }
          >
            <Card>
              <EtaSection smeId={smeId} eta={d.eta} canRecord={allowed_events.includes('record_eta')} />
            </Card>
          </Columns>
        );
      case 'handoff':
        return (
          <Columns
            aside={
              <>
                <SideCard title="Gói bàn giao gồm">
                  <ul className="space-y-1.5 text-label text-ink-soft">
                    <li>Kết luận của engine, sản phẩm được chọn và nhu cầu vốn</li>
                    <li>Mức tiếp nhận và từng điều kiện bàn giao</li>
                    <li>ETA phản hồi và hạn chi</li>
                    <li>Trạng thái từng giấy tờ</li>
                    <li>Mã bằng chứng và phiên bản bộ luật</li>
                  </ul>
                </SideCard>
                <SideCard title="Khách đã nhận gì">
                  {d.customer_advice ? (
                    <p className="text-label text-ink-soft">
                      Bản tư vấn phiên bản {d.customer_advice.version}
                      {(() => {
                        const sent = [...d.lifecycle].reverse().find((s) => s.state === 'da_gui');
                        return sent ? `, gửi ${formatDate(sent.at)}` : '';
                      })()}. Kết luận: {OUTCOME_LABELS[d.customer_advice.outcome] ?? d.customer_advice.outcome}.
                    </p>
                  ) : (
                    <p className="text-label text-ink-muted">Khách chưa nhận bản tư vấn nào.</p>
                  )}
                </SideCard>
                <SideCard title="Nhật ký hồ sơ">
                  <CaseLog detail={d} />
                </SideCard>
                <Card tone="oat">
                  <p className="text-caption text-ink-muted">
                    Thẩm định và quyết định tín dụng do bộ phận riêng của ngân hàng làm, độc lập với RM.
                  </p>
                </Card>
              </>
            }
          >
            <Card>
              <h2 className="text-display-sm">Mức tiếp nhận của hồ sơ</h2>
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
      <div
        ref={page}
        // The round assistant button floats in the bottom-right corner; the content stops short of its column so
        // it never covers a button or a figure scrolling past it.
        className={cx(
          'mx-auto max-w-7xl px-4 pt-gutter pb-24 sm:px-6 lg:px-page',
          canAsk && computed && 'sm:pr-24 lg:pr-24',
        )}
      >
        {body}
      </div>

      {/* The assistant, for the RM's own questions: closed, one round button in the bottom-right corner; open, a
          window over the page that the RM moves and resizes. The draft is not here: it is on the page, by the verdict. It sits under the evidence drawer's backdrop (z-40), so a figure opened from it covers it. */}
      {canAsk &&
        computed &&
        (aiOpen ? (
          <ChatWindow
            label="Trợ lý AI"
            title={
              <>
                <SparkIcon />
                Trợ lý AI
              </>
            }
            onClose={() => setAiOpen(false)}
          >
            <AssistantPanel key={smeId} smeId={smeId} conversation={conversation} />
          </ChatWindow>
        ) : (
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            title="Hỏi Trợ lý AI về số liệu hồ sơ"
            aria-label="Mở Trợ lý AI"
            className="fixed right-4 bottom-4 z-[35] grid size-14 place-items-center rounded-full bg-ink text-paper shadow-float transition-transform hover:scale-105 active:scale-95 sm:right-6 sm:bottom-6"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-6 w-6 text-accent" fill="currentColor">
              <path d="M8 1.5l1.4 3.6 3.6 1.4-3.6 1.4L8 11.5 6.6 7.9 3 6.5l3.6-1.4L8 1.5zM12.5 10.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4z" />
            </svg>
          </button>
        ))}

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

/** The case's standing beside an analysis view, and the button to the next step of the work. */
function NextCard({ detail, label, onClick }: { detail: CaseDetail; label: string; onClick: () => void }) {
  return (
    <>
      <SideCard title="Tình trạng hồ sơ">
        <CaseFacts detail={detail} />
      </SideCard>
      <Button variant="primary" size="lg" onClick={onClick} className="w-full">
        {label}
      </Button>
    </>
  );
}

/** DR-10 as the D record logged it: each full block's net, spike weeks cut to the median, and what the pair means. */
function StructureCard({ structure: s }: { structure: StructureView }) {
  const inPair = (b: { from_week: number }) => s.pair.some((p) => p.from_week === b.from_week);
  return (
    <SideCard title="Rà cơ cấu (DR-10)">
      <p className="text-caption text-ink-muted">
        Khối {s.block_weeks} tuần. Khoản chi trên {s.spike_multiple} lần trung vị ({formatVnd(s.median_outflow)}) được
        cắt về trung vị khi rà
        {s.spike_weeks.length > 0 ? `: tuần ${s.spike_weeks.join(', ')}` : '; không có tuần nào'}.
      </p>
      <ul className="mt-3 divide-y divide-line text-label">
        {s.blocks.map((b) => (
          <li
            key={b.from_week}
            className={cx('flex justify-between gap-3 py-1.5', inPair(b) && '-mx-2 rounded-control bg-rose px-2')}
          >
            <span className="text-ink-soft">
              Tuần {b.from_week}–{b.to_week}
            </span>
            <span className={cx('font-medium tabular-nums', b.net < 0 ? 'text-rose-ink' : 'text-ink')}>
              {formatVnd(b.net)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-label text-ink-soft">
        {!s.triggered
          ? 'Không có hai khối âm liền nhau.'
          : s.repayment_source_proven
            ? 'Có hai khối âm liền nhau, nhưng nguồn trả nợ đã chứng minh nên không tạm dừng vay.'
            : 'Hai khối âm liền nhau và chưa có nguồn trả nợ: tạm dừng khuyến nghị vay (D02).'}
      </p>
      <div className="mt-3">
        <EvidenceChip id={s.evidence_id} />
      </div>
    </SideCard>
  );
}

/** DR-08 (H03): the main plan, an agreed non-credit action that covers the need, else the D rules' loan. */
function PlanCard({ detail: { plan } }: { detail: CaseDetail }) {
  if (!plan) return null;
  return (
    <SideCard title="Kế hoạch chính (DR-08)">
      <p className="text-title text-ink">{PLAN_LABELS[plan.main_plan] ?? plan.main_plan}</p>
      <p className="mt-1 text-label text-ink-soft">
        {plan.main_plan === 'phi_tin_dung'
          ? `Đối tác đã đồng ý ${plan.action}, kịp hạn chi và lấp đủ nhu cầu; khoản vay thành phương án dự phòng.`
          : plan.responses.length > 0
            ? 'Biện pháp không cần vay thành kế hoạch chính khi đối tác đồng ý, kịp hạn chi và lấp đủ nhu cầu.'
            : 'Hồ sơ không có biện pháp nào cần đối tác đồng ý.'}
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
    <SideCard title="Kiểm mục đích vay (DR-14)">
      <dl className="divide-y divide-line text-label">
        {[
          [
            'Hóa đơn thụ hưởng',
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
          ['Số tiền còn phải trả', formatVnd(eta.critical_bill_amount)],
          ['Đến hạn', eta.deadline ? formatDate(eta.deadline) : '—'],
          ...(profile?.existing_debt != null
            ? [
                [
                  `Dư nợ hiện hữu${profile.main_bank ? ` (${profile.main_bank})` : ''}`,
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
        Tiền vay chỉ trả khoản chi gây thiếu hụt, không trả dư nợ hiện hữu (O08 kiểm bản nháp).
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
  ['Phân tích', ['cash', 'offers', 'draft']],
  'documents',
  ['Xử lý và bàn giao', ['eta', 'handoff']],
  'audit',
];

const VIEW_HINTS: Partial<Record<CaseView, string>> = {
  cash: 'Số dư 26 tuần, thâm hụt và mức đệm',
  offers: 'Biện pháp không cần vay và so sánh phương án',
  draft: 'Duyệt bản nháp gửi khách',
  eta: 'Hạn chi và ETA phản hồi (H01)',
  handoff: 'Ba điều kiện sang mức 3 (H02)',
};

function CaseNav({ view, onOpen, detail }: { view: CaseView; onOpen: (v: CaseView) => void; detail: CaseDetail }) {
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
  // The API lists the case's tasks in the order they should be done; the first is the RM's next step.
  const next = detail.tasks[0];
  const nextView = next ? TASK_VIEWS[next.kind] : undefined;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-2.5 py-2 xl:flex-nowrap">
      <nav ref={nav} aria-label="Hồ sơ" className="tabs-bar min-w-0 flex-1 xl:flex-none xl:flex-nowrap">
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
                {inside ? `${label} · ${VIEW_LABELS[view]}` : label}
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
      {next && (
        <button
          type="button"
          disabled={!nextView}
          onClick={() => nextView && onOpen(nextView)}
          className="flex min-w-0 max-w-md items-center gap-3 rounded-control bg-mint px-3.5 py-2 xl:ml-auto text-left text-mint-ink transition-colors hover:bg-mint/70"
        >
          <span className="eyebrow shrink-0 text-current">Việc tiếp theo</span>
          <span className="min-w-0 truncate text-label font-medium text-ink" title={next.text ?? undefined}>
            {next.text ?? (
              <>
                {TASK_LABELS[next.kind] ?? next.kind}
                {next.item_name && ` · ${next.item_name}`}
              </>
            )}
          </span>
          <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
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
          <span>Đồng ý tra cứu thông tin tín dụng CIC</span>
        </label>
        <label className={option}>
          <input
            type="checkbox"
            checked={customerData}
            onChange={(e) => setCustomerData(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>Đồng ý sử dụng dữ liệu tài khoản, công nợ, hoá đơn</span>
        </label>
        <label className={option}>
          <input
            type="checkbox"
            checked={taxInvoice}
            onChange={(e) => setTaxInvoice(e.target.checked)}
            className="h-4 w-4 accent-ink"
          />
          <span>Tùy chọn: tờ khai thuế và hóa đơn điện tử</span>
        </label>
      </div>
      <fieldset className="mt-5 flex flex-wrap items-center gap-2">
        <legend className="eyebrow mb-2">Kênh khách đồng ý</legend>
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
        {consent.isPending ? 'Đang chạy phân tích…' : 'Ghi nhận đồng ý và chạy phân tích'}
      </Button>
      {consent.isError && <p className="mt-3 text-label text-rose-ink">{errorText(consent.error)}</p>}
    </>
  );
  if (compact) return form;
  return (
    <Card padding="lg">
      <p className="eyebrow">Bước 1 · Xác nhận đồng ý</p>
      <h2 className="mt-3 text-display-sm">Ghi nhận đồng ý khách đã ký ngoài hệ thống</h2>
      <p className="mt-2 text-label text-ink-muted">
        Khách có tài khoản tự đồng ý trên cổng khách hàng. RM chỉ ghi khi khách đồng ý qua văn bản giấy hoặc điện thoại,
        và phải ghi kênh.
      </p>
      {form}
    </Card>
  );
}

// A tinted icon per figure; the label is a mono eyebrow and the figure a display number, as Clay sets its stats.
const KPI_ICONS = {
  deficit: 'M3 5l5 6 3-3 6 7M17 15v-4M17 15h-4',
  buffer: 'M10 2.5l6 2.5v4.5c0 4-2.6 6.7-6 8-3.4-1.3-6-4-6-8V5l6-2.5z',
  need: 'M3 10h14M10 3v14',
  week: 'M4 4h12v13H4zM4 8h12M8 2v4M12 2v4',
} as const;

function Vnd({ value }: { value: number }) {
  return (
    <span className="amount">
      {formatAmount(value)}
      <span className="amount-unit">₫</span>
    </span>
  );
}

function KpiCards({ cash }: { cash: CashView }) {
  const open = useUi((s) => s.openEvidence);
  // Colour marks meaning, not the card: the icon takes the figure's tone, and a figure that is bad news turns rose.
  const short = cash.factual_deficit > 0;
  const quiet = 'bg-sand text-ink-soft';
  const kpis = [
    {
      label: 'Thâm hụt thực tế',
      figure: <Vnd value={cash.factual_deficit} />,
      note: 'Số dư thấp nhất dưới 0, theo Phụ lục A',
      ev: cash.evidence.C02,
      icon: 'deficit',
      tint: short ? 'bg-rose text-rose-ink' : quiet,
      alert: short,
    },
    {
      label: 'Mức đệm an toàn',
      figure: <Vnd value={cash.buffer} />,
      note: 'Phương pháp của đội, tách khỏi thâm hụt',
      ev: cash.evidence.C03,
      icon: 'buffer',
      tint: 'bg-mint text-mint-ink',
      alert: false,
    },
    {
      label: 'Nhu cầu vốn',
      figure: <Vnd value={cash.need} />,
      note: 'Để số dư thấp nhất không dưới mức đệm',
      ev: cash.evidence.C04,
      icon: 'need',
      tint: 'bg-sky text-brand',
      alert: false,
    },
    {
      label: 'Tuần bắt đầu âm',
      figure: cash.first_negative_week ? `Tuần ${cash.first_negative_week}` : 'Không âm',
      note: `${cash.negative_weeks} tuần âm · thấp nhất tuần ${cash.lowest_week}`,
      ev: cash.evidence.C02,
      icon: 'week',
      tint: cash.first_negative_week ? 'bg-butter text-butter-ink' : quiet,
      alert: false,
    },
  ] as const;

  // Four across only when the column holds four cards wide enough for a ten-digit amount; else two by two.
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-gutter @lg:grid-cols-2 @[60rem]:grid-cols-4">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => k.ev && open(k.ev)}
            className={`group @container flex flex-col text-left ${cardClass({ interactive: true })}`}
          >
            {/* The label gets the whole header row; the evidence id sits at the foot so it never truncates the label. */}
            <span className="flex w-full items-center gap-2.5">
              <span className={`grid size-7 shrink-0 place-items-center rounded-chip ${k.tint}`}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d={KPI_ICONS[k.icon]} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="eyebrow min-w-0">{k.label}</span>
            </span>
            <span
              className={`mt-3 block text-display-sm @[14rem]:text-display-md ${k.alert ? 'text-rose-ink' : 'text-ink'}`}
            >
              {k.figure}
            </span>
            <span className="mt-1 block flex-1 text-caption text-ink-muted">{k.note}</span>
            <span className="mt-3 border-t border-line pt-2.5 font-mono text-[11px] text-ink-faint group-hover:text-brand">
              {k.ev} ↗
            </span>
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
        <h2 className="text-display-sm">Số dư cuối tuần, 26 tuần</h2>
        <p className="flex flex-wrap gap-4 text-caption text-ink-muted">
          <Legend color={CHART_COLORS.balance}>Số dư</Legend>
          <Legend color={CHART_COLORS.buffer} dashed>
            Mức đệm {shortVnd(cash.buffer)}
          </Legend>
          <Legend color={CHART_COLORS.zero}>Mức 0</Legend>
          {after && deferral?.to_date && (
            <Legend color={CHART_COLORS.deferral} dashed>
              Nếu nhà cung cấp gia hạn tới {formatDate(deferral.to_date)}
            </Legend>
          )}
          {cash.negative_stretches.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-ink/15" /> Giai đoạn âm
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
              tickFormatter={(w) => `T${w}`}
              fontSize={11}
              tick={{ fill: CHART_COLORS.axisText }}
              axisLine={{ stroke: CHART_COLORS.grid }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={shortVnd}
              fontSize={11}
              width={70}
              tick={{ fill: CHART_COLORS.axisText }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => formatVnd(Number(value))}
              labelFormatter={(w) => `Tuần ${w}`}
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
                value: `Đáy tuần ${cash.lowest_week} · ${shortVnd(cash.lowest)}`,
                // Beside the dot when it sits at either end of the chart, so the label never runs off its edge.
                position: cash.lowest_week > cash.weeks.length - 4 ? 'left' : cash.lowest_week < 4 ? 'right' : 'bottom',
                fontSize: 11,
                fill: CHART_COLORS.axisText,
              }}
            />
            {after && (
              <Line
                dataKey="after"
                name="Nếu nhà cung cấp gia hạn"
                stroke={CHART_COLORS.deferral}
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              dataKey="balance"
              name="Số dư"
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
        <h3 className="section-title flex-1">Giai đoạn số dư âm ({cash.negative_stretches.length})</h3>
        <button
          type="button"
          onClick={() => cash.evidence.C02 && open(cash.evidence.C02)}
          className={`${badgeClass({ mono: true, size: 'sm' })} hover:bg-sand-strong`}
        >
          {cash.evidence.C02} ↗
        </button>
      </div>
      <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
        {cash.negative_stretches.map((s) => {
          const from = weekOf(s.from_week);
          const to = weekOf(s.to_week);
          return (
            <li key={s.from_week} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
              <span className="tabular-nums text-ink-soft">
                Từ <span className="fig">tuần {s.from_week}</span>
                {from && <span className="text-ink-muted"> ({formatDate(from.start)})</span>} đến{' '}
                {s.open_at_end ? (
                  <span className="font-medium text-rose-ink">còn âm đến hết kỳ</span>
                ) : (
                  <>
                    <span className="fig">tuần {s.to_week}</span>
                    {to && <span className="text-ink-muted"> ({formatDate(to.end)})</span>}
                  </>
                )}
              </span>
              <span className="font-medium text-rose-ink tabular-nums">Thấp nhất {formatVnd(s.lowest)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
