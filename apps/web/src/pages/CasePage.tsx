import { type CashView, type DemoUser, getAuditOptions, getCaseOptions, recordConsentMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { errorText, refreshCase } from '../caseCache';
import { AssistantPanel } from '../components/AssistantPanel';
import { CustomerView } from '../components/CustomerView';
import { ActionList, DocumentList, OfferComparison, VerdictBar } from '../components/Evaluation';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { ReviewPanel } from '../components/ReviewPanel';
import { formatAmount, formatDate, formatVnd, STATE_LABELS, shortVnd } from '../format';
import { useUi } from '../store';
import { BADGE_TONES, CHART_COLORS, STATE_DOTS, STATE_TONES } from '../tokens';
import { PanelIcon } from './AppLayout';

type Tab = 'cash' | 'offers' | 'actions' | 'documents' | 'audit';

export function CasePage({ smeId, me }: { smeId: string; me: DemoUser }) {
  const detail = useQuery(getCaseOptions({ path: { sme_id: smeId } }));
  const [tab, setTab] = useState<Tab>('cash');
  const [aiTab, setAiTab] = useState<'draft' | 'ask'>('draft');
  const [aiOpen, setAiOpen] = useState(true);

  if (detail.isPending) {
    return <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-ink-muted sm:px-6 lg:px-8">Đang tải hồ sơ…</div>;
  }
  if (detail.isError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-rose-ink sm:px-6 lg:px-8">
        {errorText(detail.error)}
      </div>
    );
  }

  const { summary, state, allowed_events, cash, evaluation, conversation } = detail.data;
  // The assistant exists only while the API allows this user to ask.
  const canAsk = allowed_events.includes('ask');
  const ai = aiTab === 'ask' && !canAsk ? 'draft' : aiTab;
  const computed = Boolean(cash && evaluation);
  const stateTone = STATE_TONES[state] ?? 'neutral';

  const staff = me.role !== 'khach_hang';
  const meta = [
    summary.loai_hinh,
    summary.nganh,
    `Chi trọng yếu ${summary.ngay_chi_trong_yeu ? formatDate(summary.ngay_chi_trong_yeu) : 'không có'}`,
  ].join(' · ');

  // One row, 3.5rem tall from xl, pinned while the page scrolls; the AI column sticks just below it.
  // Narrower screens wrap it into a second line.
  const subHeader = (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8 xl:h-[calc(3.5rem-1px)] xl:flex-nowrap xl:py-0">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 lg:flex-nowrap">
          {staff && (
            <>
              <Link to="/cases" search={{ q: '' }} className="shrink-0 text-sm text-ink-muted hover:text-ink">
                Hồ sơ
              </Link>
              <span aria-hidden="true" className="text-ink-faint">
                /
              </span>
            </>
          )}
          {/* The name keeps its width up to 32rem; the details beside it give way first. */}
          <h1 className="display min-w-0 truncate text-lg lg:max-w-lg lg:shrink-0" title={summary.ten_doanh_nghiep}>
            {summary.ten_doanh_nghiep}
          </h1>
          <span className="chip shrink-0 font-mono text-[11px]">{summary.sme_id}</span>
          <p className="min-w-0 basis-full truncate text-xs text-ink-muted lg:basis-auto" title={meta}>
            {meta}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {staff ? (
            <>
              <span className="chip">{summary.pham_vi_tu_van === 'chi_vpbank' ? 'Chỉ VPBank' : 'Thị trường'}</span>
              <span className={`chip ${BADGE_TONES[stateTone]}`}>
                <span className={`dot ${STATE_DOTS[state] ?? 'bg-ink-faint'}`} />
                {STATE_LABELS[state] ?? state}
              </span>
            </>
          ) : (
            // Customers see two plain states, not the internal workflow.
            <span className={`chip ${BADGE_TONES[state === 'da_duyet' ? 'ok' : 'warn']}`}>
              <span className={`dot ${state === 'da_duyet' ? 'bg-mint-ink' : 'bg-butter-ink'}`} />
              {state === 'da_duyet' ? 'Đã có khuyến nghị' : 'Đang xử lý'}
            </span>
          )}
          {/* The column closes from its own header; this brings it back. */}
          {staff && computed && !aiOpen && (
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="btn btn-secondary hidden py-1 text-xs xl:inline-flex"
            >
              <SparkIcon />
              Mở Trợ lý AI
            </button>
          )}
        </div>
      </div>
    </header>
  );

  if (me.role === 'khach_hang') {
    return (
      <div>
        {subHeader}
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
          <CustomerView detail={detail.data} />
        </div>
      </div>
    );
  }

  const tabs: ReadonlyArray<readonly [Tab, string, number | null]> = [
    ['cash', 'Dòng tiền 26 tuần', null],
    ['offers', 'So sánh phương án', evaluation?.offers.length ?? 0],
    ['actions', 'Phi tín dụng', evaluation?.actions.length ?? 0],
    ['documents', 'Hồ sơ', evaluation?.documents.length ?? 0],
    ['audit', 'Nhật ký', null],
  ];

  const splitActive = computed && aiOpen;

  return (
    <div>
      {subHeader}
      <div
        className={
          splitActive ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] 2xl:grid-cols-[minmax(0,1fr)_26.5rem]' : ''
        }
      >
        <div className={`${splitActive ? '' : 'mx-auto max-w-6xl '}min-w-0 space-y-5 px-4 py-6 sm:px-6 lg:px-8`}>
          {allowed_events.includes('record_consent') && <ConsentCard smeId={smeId} />}
          {evaluation && <VerdictBar evaluation={evaluation} />}
          {cash && <KpiCards cash={cash} compact={splitActive} />}
          {computed && cash && evaluation ? (
            <section className="card overflow-hidden">
              <div role="tablist" aria-label="Chi tiết phân tích" className="tabs-bar bg-paper px-3 sm:px-5">
                {tabs.map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    className="tab-item"
                  >
                    <span>{label}</span>
                    {count !== null && (
                      <span className="rounded-full bg-sand px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                        {count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div role="tabpanel" className="p-5 sm:p-6">
                {tab === 'cash' && <CashChart cash={cash} />}
                {tab === 'offers' && <OfferComparison evaluation={evaluation} />}
                {tab === 'actions' && <ActionList actions={evaluation.actions} />}
                {tab === 'documents' && <DocumentList documents={evaluation.documents} />}
                {tab === 'audit' && <AuditLog smeId={smeId} />}
              </div>
            </section>
          ) : (
            <section className="card p-5 sm:p-6">
              <AuditLog smeId={smeId} />
            </section>
          )}
        </div>

        {splitActive && (
          <aside className="flex flex-col border-t border-line bg-paper xl:sticky xl:top-14 xl:h-[calc(100vh-3.5rem)] xl:border-t-0 xl:border-l">
            <div className="shrink-0 border-b border-line px-5 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <SparkIcon />
                  Trợ lý AI
                </h2>
                <div className="flex items-center gap-1.5">
                  {canAsk && (
                    <div role="tablist" className="segmented">
                      {(
                        [
                          ['draft', 'Bản nháp'],
                          ['ask', 'Hỏi đáp'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={ai === id}
                          onClick={() => setAiTab(id)}
                          className="segment flex items-center gap-1.5 py-1 text-xs"
                        >
                          <span>{label}</span>
                          {id === 'ask' && conversation.length > 0 && (
                            <span className="rounded-full bg-sand-strong px-1.5 py-0.2 font-mono text-[10px] text-ink-soft">
                              {conversation.length}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setAiOpen(false)}
                    title="Đóng Trợ lý AI"
                    aria-label="Đóng Trợ lý AI"
                    className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-sand hover:text-ink xl:grid"
                  >
                    <PanelIcon side="right" />
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Chỉ diễn giải kết quả của engine · RM duyệt trước khi khách hàng thấy.
              </p>
            </div>
            <div className="flex min-h-0 flex-1 flex-col">
              {ai === 'draft' ? (
                <ReviewPanel smeId={smeId} detail={detail.data} />
              ) : (
                <AssistantPanel smeId={smeId} conversation={conversation} />
              )}
            </div>
          </aside>
        )}
      </div>
      <EvidenceDrawer smeId={smeId} />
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

function ConsentCard({ smeId }: { smeId: string }) {
  const [cic, setCic] = useState(false);
  const [customerData, setCustomerData] = useState(false);
  const queryClient = useQueryClient();
  const path = { path: { sme_id: smeId } };
  // Refresh on failure too: a refused event is in the audit log, and a model outage leaves the case computed.
  const consent = useMutation({
    ...recordConsentMutation(),
    onSettled: (data) => refreshCase(queryClient, smeId, data),
  });

  return (
    <section className="card p-5 sm:p-6">
      <p className="eyebrow">Bước 1 · Xác nhận đồng ý</p>
      <h2 className="display mt-1 text-xl">Ghi nhận đồng ý của khách hàng</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Bắt buộc trước khi tra cứu CIC và phân tích dữ liệu khách hàng (giả định đã có trong sandbox).
      </p>
      <div className="mt-4 space-y-2">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper-sunken px-3.5 py-2.5 text-sm text-ink transition-colors hover:border-line-strong">
          <input
            type="checkbox"
            checked={cic}
            onChange={(e) => setCic(e.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          <span>Đồng ý tra cứu thông tin tín dụng CIC</span>
        </label>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper-sunken px-3.5 py-2.5 text-sm text-ink transition-colors hover:border-line-strong">
          <input
            type="checkbox"
            checked={customerData}
            onChange={(e) => setCustomerData(e.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          <span>Đồng ý sử dụng dữ liệu tài khoản, công nợ, hoá đơn</span>
        </label>
      </div>
      <button
        type="button"
        disabled={!cic || !customerData || consent.isPending}
        onClick={() => consent.mutate({ ...path, body: { cic, customer_data: customerData } })}
        className="btn btn-primary mt-5"
      >
        {consent.isPending ? 'Đang chạy phân tích…' : 'Ghi nhận đồng ý và chạy phân tích'}
      </button>
      {consent.isError && <p className="mt-2 text-sm text-rose-ink">{errorText(consent.error)}</p>}
    </section>
  );
}

// A grey icon per figure, as Mercury marks its rows; the figure stays in ink at regular weight, as Mercury sets balances.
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

function KpiCards({ cash, compact }: { cash: CashView; compact: boolean }) {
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

  return (
    <div className={`grid grid-cols-1 gap-3.5 sm:grid-cols-2 ${compact ? '2xl:grid-cols-4' : 'lg:grid-cols-4'}`}>
      {kpis.map((k) => (
        <button
          key={k.label}
          type="button"
          onClick={() => k.ev && open(k.ev)}
          className="card group flex flex-col p-4 text-left transition-colors hover:border-line-strong"
        >
          {/* The label gets the whole header row; the evidence id sits at the foot so it never truncates the label. */}
          <div className="flex w-full items-center">
            <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink-muted">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${k.tint}`}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d={KPI_ICONS[k.icon]} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span>{k.label}</span>
            </span>
          </div>
          <p className={`mt-3 text-xl font-semibold leading-tight ${k.alert ? 'text-rose-ink' : 'text-ink'}`}>
            {k.figure}
          </p>
          <p className="mt-1.5 flex-1 text-xs leading-relaxed text-ink-muted">{k.note}</p>
          <span className="mt-3 font-mono text-[11px] text-ink-faint group-hover:text-brand">{k.ev} ↗</span>
        </button>
      ))}
    </div>
  );
}

function CashChart({ cash }: { cash: CashView }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-lg">Số dư cuối tuần, 26 tuần</h2>
        <p className="flex flex-wrap gap-4 text-xs text-ink-muted">
          <Legend color={CHART_COLORS.balance}>Số dư</Legend>
          <Legend color={CHART_COLORS.buffer} dashed>
            Mức đệm {shortVnd(cash.buffer)}
          </Legend>
          <Legend color={CHART_COLORS.zero}>Mức 0</Legend>
          {cash.negative_stretches.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-ink/15" /> Giai đoạn âm
            </span>
          )}
        </p>
      </div>
      <div className="mt-4 h-72 sm:h-80">
        <ResponsiveContainer>
          <LineChart data={cash.weeks} margin={{ top: 16, right: 20, left: 8 }}>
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
                border: '1px solid #eceef2',
                background: '#ffffff',
                boxShadow: '0 4px 16px rgba(30, 30, 42, 0.08)',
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
          className="chip font-mono text-[11px] hover:bg-sand-strong"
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
              <span className="tabular-nums text-ink">
                Từ tuần {s.from_week}
                {from && ` (${formatDate(from.start)})`} đến{' '}
                {s.open_at_end ? (
                  <span className="font-medium text-rose-ink">còn âm đến hết kỳ</span>
                ) : (
                  <>
                    tuần {s.to_week}
                    {to && ` (${formatDate(to.end)})`}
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

function AuditLog({ smeId }: { smeId: string }) {
  const audit = useQuery(getAuditOptions({ path: { sme_id: smeId } }));
  return (
    <>
      <h2 className="display text-lg">Nhật ký kiểm toán</h2>
      {audit.isPending && <p className="mt-2 text-sm text-ink-muted">Đang tải nhật ký…</p>}
      {audit.data?.length === 0 && <p className="mt-2 text-sm text-ink-muted">Chưa có sự kiện.</p>}
      {/* A timeline in the manner of Distill: a dot per event joined by a hairline. */}
      <ol className="mt-4">
        {audit.data?.map((e, i, all) => (
          <li key={e.seq} className="relative flex gap-4 pb-4 last:pb-0">
            {i < all.length - 1 && <span className="absolute top-4 bottom-0 left-[5px] w-px bg-line-strong" />}
            <span
              className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-paper-raised ${e.accepted ? 'bg-sand-strong' : 'bg-rose-ink'}`}
            />
            <div className="min-w-0 flex-1 text-sm">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className={`font-mono text-xs font-medium ${e.accepted ? 'text-ink' : 'text-rose-ink'}`}>
                  #{e.seq} {e.event}
                </span>
                <span className="font-mono text-[11px] text-ink-faint">{e.recorded_at.slice(0, 19)}</span>
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {e.actor} ({e.role}) · {e.from_state} → {e.to_state}
                {!e.accepted && <span className="text-rose-ink"> · từ chối: {String(e.detail.reason)}</span>}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
