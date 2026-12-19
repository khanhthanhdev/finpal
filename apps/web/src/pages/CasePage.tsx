import { type CashView, type DemoUser, getCaseOptions, recordConsentMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { type ReactNode, useRef, useState } from 'react';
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
import { AuditLog } from '../components/AuditLog';
import { CaseOverview, DocumentChecklist, HandoffPanel } from '../components/CaseWork';
import { CustomerView } from '../components/CustomerView';
import { ActionList, OfferComparison, VerdictBar } from '../components/Evaluation';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { ReviewPanel } from '../components/ReviewPanel';
import { SelectionAsk } from '../components/SelectionAsk';
import { CHANNEL_LABELS, formatAmount, formatDate, formatVnd, STATE_LABELS, shortVnd } from '../format';
import { useUi } from '../store';
import { CHART_COLORS, STATE_DOTS, STATE_TONES } from '../tokens';
import { Badge, badgeClass } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, cardClass } from '../ui/Card';
import { cx } from '../ui/cx';
import { PanelIcon } from './AppLayout';

type Tab = 'overview' | 'cash' | 'offers' | 'actions' | 'documents' | 'handoff' | 'audit';

export function CasePage({ smeId, me }: { smeId: string; me: DemoUser }) {
  const detail = useQuery(getCaseOptions({ path: { sme_id: smeId } }));
  const [tab, setTab] = useState<Tab>('overview');
  const [aiTab, setAiTab] = useState<'draft' | 'ask'>('draft');
  const [aiOpen, setAiOpen] = useState(true);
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
  const ai = aiTab === 'ask' && !canAsk ? 'draft' : aiTab;
  const computed = Boolean(cash && evaluation);
  const stateTone = STATE_TONES[state] ?? 'neutral';

  const staff = me.role !== 'khach_hang';
  const meta = [
    summary.loai_hinh,
    summary.nganh,
    `Chi trọng yếu ${summary.ngay_chi_trong_yeu ? formatDate(summary.ngay_chi_trong_yeu) : 'không có'}`,
  ].join(' · ');

  // A white bar floating on the canvas, as Clay's navigation does, pinned while the page scrolls. From xl it is
  // one row, as tall as the sidebar's brand row; narrower screens wrap it. The canvas behind it hides the
  // content scrolling under the gap above the bar.
  const subHeader = (
    <header className="sticky top-0 z-30 bg-paper-sunken px-4 pt-3 sm:px-6 lg:px-page">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-tile bg-paper px-5 py-3 shadow-tile xl:h-header xl:flex-nowrap xl:py-0">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 xl:flex-nowrap">
          {/* Breadcrumb, name and id stay on one line. From xl the name keeps its width up to 32rem and the
              details beside it give way first; narrower, the name truncates so it never runs under the badges,
              and the details take a line of their own. */}
          <div className="flex min-w-0 items-center gap-x-3 max-xl:basis-full xl:shrink-0">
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
            <h1 className="min-w-0 truncate text-display-sm xl:max-w-lg xl:shrink-0" title={summary.ten_doanh_nghiep}>
              {summary.ten_doanh_nghiep}
            </h1>
            <Badge mono size="sm" className="shrink-0">
              {summary.sme_id}
            </Badge>
          </div>
          <p className="min-w-0 basis-full truncate text-caption text-ink-muted xl:basis-auto" title={meta}>
            {meta}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {staff ? (
            <>
              <Badge>{summary.pham_vi_tu_van === 'chi_vpbank' ? 'Chỉ VPBank' : 'Thị trường'}</Badge>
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
          {/* The column closes from its own header; this brings it back. */}
          {staff && computed && !aiOpen && (
            <Button size="sm" variant="accent" onClick={() => setAiOpen(true)} className="max-xl:hidden">
              <SparkIcon />
              Mở Trợ lý AI
            </Button>
          )}
        </div>
      </div>
    </header>
  );

  if (me.role === 'khach_hang') {
    return (
      <div>
        {subHeader}
        <div className="mx-auto max-w-3xl space-y-gutter px-4 py-10 sm:px-6">
          <CustomerView smeId={smeId} detail={detail.data} />
        </div>
      </div>
    );
  }

  const tabs: ReadonlyArray<readonly [Tab, string, number | null]> = [
    ['overview', 'Tổng quan', detail.data.tasks.length],
    ['cash', 'Dòng tiền 26 tuần', null],
    ['offers', 'So sánh phương án', evaluation?.offers.length ?? 0],
    ['actions', 'Phi tín dụng', evaluation?.actions.length ?? 0],
    ['documents', 'Giấy tờ', detail.data.documents.length],
    ['handoff', 'ETA và bàn giao', null],
    ['audit', 'Nhật ký', null],
  ];

  const splitActive = computed && aiOpen;

  return (
    <div>
      {subHeader}
      <div
        ref={page}
        className={cx(
          'px-4 py-gutter sm:px-6 lg:px-page',
          splitActive
            ? 'space-y-gutter xl:grid xl:grid-cols-[minmax(0,1fr)_25rem] xl:items-start xl:gap-gutter xl:space-y-0 2xl:grid-cols-[minmax(0,1fr)_28rem]'
            : 'mx-auto max-w-6xl',
        )}
      >
        <div className="min-w-0 space-y-gutter">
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
          {evaluation && <VerdictBar evaluation={evaluation} />}
          {cash && <KpiCards cash={cash} compact={splitActive} />}
          {computed && cash && evaluation ? (
            <Card padding="none" className="overflow-hidden">
              <div role="tablist" aria-label="Chi tiết phân tích" className="tabs-bar border-b border-line p-2.5">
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
                      <Badge mono size="sm">
                        {count}
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
              <div role="tabpanel" className="p-tile">
                {tab === 'overview' && <CaseOverview detail={detail.data} />}
                {tab === 'cash' && <CashChart cash={cash} />}
                {tab === 'offers' && <OfferComparison evaluation={evaluation} />}
                {tab === 'actions' && <ActionList actions={evaluation.actions} />}
                {tab === 'documents' && <DocumentChecklist smeId={smeId} detail={detail.data} />}
                {tab === 'handoff' && <HandoffPanel smeId={smeId} detail={detail.data} />}
                {tab === 'audit' && <AuditLog smeId={smeId} />}
              </div>
            </Card>
          ) : (
            <Card>
              <AuditLog smeId={smeId} />
            </Card>
          )}
        </div>

        {/* A panel of its own beside the figures, pinned below the header bar: top = bar offset (0.75rem) +
            bar (4rem) + gutter (1.25rem); height leaves a gutter at the bottom. */}
        {splitActive && (
          <Card
            as="aside"
            padding="none"
            radius="panel"
            className="flex flex-col overflow-hidden xl:sticky xl:top-[6rem] xl:h-[calc(100vh-7.25rem)]"
          >
            <div className="shrink-0 border-b border-line px-tile py-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-title">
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
                          className="segment flex items-center gap-1.5 py-1 text-caption"
                        >
                          <span>{label}</span>
                          {id === 'ask' && conversation.length > 0 && (
                            <span className="font-mono text-[10px] text-ink-muted">{conversation.length}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setAiOpen(false)}
                    title="Đóng Trợ lý AI"
                    aria-label="Đóng Trợ lý AI"
                    className="max-xl:hidden"
                  >
                    <PanelIcon side="right" />
                  </Button>
                </div>
              </div>
              <p className="mt-1.5 text-caption text-ink-muted">
                Chỉ diễn giải kết quả của engine · RM duyệt trước khi khách hàng thấy.
              </p>
            </div>
            <div className="flex min-h-0 flex-1 flex-col">
              {ai === 'draft' ? (
                <ReviewPanel smeId={smeId} detail={detail.data} />
              ) : (
                <AssistantPanel key={smeId} smeId={smeId} conversation={conversation} />
              )}
            </div>
          </Card>
        )}
      </div>
      {/* Selected figures, text or an earlier answer go with the next question to the assistant. */}
      {canAsk && computed && (
        <SelectionAsk
          smeId={smeId}
          within={page}
          onAdd={() => {
            setAiOpen(true);
            setAiTab('ask');
          }}
        />
      )}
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

/** Consent the customer gave the RM outside the system, on paper or by phone; the RM names the channel (DQ-10). */
function ConsentCard({ smeId }: { smeId: string }) {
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
  });

  const option = `${cardClass({ tone: 'oat', padding: 'none' })} flex cursor-pointer items-center gap-3 px-4 py-3.5 text-label text-ink transition-shadow hover:bg-paper hover:shadow-raised has-checked:bg-paper has-checked:shadow-tile`;

  return (
    <Card padding="lg">
      <p className="eyebrow">Bước 1 · Xác nhận đồng ý</p>
      <h2 className="mt-3 text-display-sm">Ghi nhận đồng ý khách đã ký ngoài hệ thống</h2>
      <p className="mt-2 text-label text-ink-muted">
        Khách có tài khoản tự đồng ý trên cổng khách hàng. RM chỉ ghi khi khách đồng ý qua văn bản giấy hoặc điện thoại,
        và phải ghi kênh.
      </p>
      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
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
        className="mt-6"
      >
        {consent.isPending ? 'Đang chạy phân tích…' : 'Ghi nhận đồng ý và chạy phân tích'}
      </Button>
      {consent.isError && <p className="mt-3 text-label text-rose-ink">{errorText(consent.error)}</p>}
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
    <div className={`grid grid-cols-1 gap-gutter sm:grid-cols-2 ${compact ? '2xl:grid-cols-4' : 'lg:grid-cols-4'}`}>
      {kpis.map((k) => (
        <button
          key={k.label}
          type="button"
          onClick={() => k.ev && open(k.ev)}
          className={`group flex flex-col text-left ${cardClass({ interactive: true })}`}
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
          <span className={`mt-5 block text-display-md ${k.alert ? 'text-rose-ink' : 'text-ink'}`}>{k.figure}</span>
          <span className="mt-2 block flex-1 text-caption text-ink-muted">{k.note}</span>
          <span className="mt-5 border-t border-line pt-3 font-mono text-[11px] text-ink-faint group-hover:text-brand">
            {k.ev} ↗
          </span>
        </button>
      ))}
    </div>
  );
}

function CashChart({ cash }: { cash: CashView }) {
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
          {cash.negative_stretches.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-ink/15" /> Giai đoạn âm
            </span>
          )}
        </p>
      </div>
      <div className="mt-6 h-72 sm:h-80">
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
