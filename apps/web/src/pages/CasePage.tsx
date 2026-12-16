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
import { BADGE_TONES, CHART_COLORS, DOT_TONES, STATE_TONES } from '../tokens';

const TABS = [
  ['cash', 'Dòng tiền 26 tuần'],
  ['offers', 'So sánh phương án'],
  ['actions', 'Phi tín dụng'],
  ['documents', 'Hồ sơ'],
  ['assistant', 'Hỏi trợ lý'],
  ['audit', 'Nhật ký'],
] as const;
type Tab = (typeof TABS)[number][0];

export function CasePage({ smeId, me }: { smeId: string; me: DemoUser }) {
  const detail = useQuery(getCaseOptions({ path: { sme_id: smeId } }));
  const [selected, setTab] = useState<Tab>('cash');

  if (detail.isPending) return <p className="text-ink-muted">Đang tải…</p>;
  if (detail.isError) return <p className="text-rose-ink">{errorText(detail.error)}</p>;
  const { summary, state, allowed_events, cash, evaluation, conversation } = detail.data;
  // The assistant tab exists only while the API allows this user to ask.
  const canAsk = allowed_events.includes('ask');
  const tabs = TABS.filter(([id]) => id !== 'assistant' || canAsk);
  const tab = selected === 'assistant' && !canAsk ? 'cash' : selected;

  const stateTone = STATE_TONES[state] ?? 'neutral';
  const header = (
    <header>
      {me.role !== 'khach_hang' && (
        <nav className="flex items-center gap-2 text-sm text-ink-muted">
          <Link to="/cases" search={{ q: '' }} className="hover:text-ink">
            Hồ sơ khách hàng
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-mono text-xs text-ink">{summary.sme_id}</span>
        </nav>
      )}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="display text-3xl">{summary.ten_doanh_nghiep}</h1>
          <p className="mt-2 font-mono text-xs text-ink-muted">
            {summary.sme_id} · {summary.loai_hinh} · {summary.nganh} · ngày chi trọng yếu{' '}
            {summary.ngay_chi_trong_yeu ? formatDate(summary.ngay_chi_trong_yeu) : 'không có'}
          </p>
        </div>
        <div className="flex gap-2">
          <span className="chip">{summary.pham_vi_tu_van === 'chi_vpbank' ? 'Chỉ VPBank' : 'Thị trường'}</span>
          <span className={`chip ${BADGE_TONES[stateTone]}`}>
            <span className={`dot ${DOT_TONES[stateTone]}`} />
            {STATE_LABELS[state] ?? state}
          </span>
        </div>
      </div>
    </header>
  );

  if (me.role === 'khach_hang')
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <CustomerView detail={detail.data} />
      </div>
    );

  return (
    <div className="space-y-6">
      {header}
      {allowed_events.includes('record_consent') && <ConsentCard smeId={smeId} />}
      {evaluation && <VerdictBar evaluation={evaluation} />}
      {cash && <KpiCards cash={cash} />}
      {cash && evaluation ? (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <section className="lg:col-span-8">
            <div role="tablist" className="segmented">
              {tabs.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className="segment"
                >
                  {label}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="card mt-3 p-5">
              {tab === 'cash' && <CashChart cash={cash} />}
              {tab === 'offers' && <OfferComparison evaluation={evaluation} />}
              {tab === 'actions' && <ActionList actions={evaluation.actions} />}
              {tab === 'documents' && <DocumentList documents={evaluation.documents} />}
              {tab === 'assistant' && <AssistantPanel smeId={smeId} conversation={conversation} />}
              {tab === 'audit' && <AuditLog smeId={smeId} />}
            </div>
          </section>
          <div className="lg:sticky lg:top-6 lg:col-span-4">
            <ReviewPanel smeId={smeId} detail={detail.data} />
          </div>
        </div>
      ) : (
        <section className="card p-5">
          <AuditLog smeId={smeId} />
        </section>
      )}
      <EvidenceDrawer smeId={smeId} />
    </div>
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
    <section className="card p-6">
      <h2 className="display text-xl">Ghi nhận đồng ý của khách hàng</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Bắt buộc trước khi tra cứu CIC và phân tích dữ liệu khách hàng (giả định đã có trong sandbox).
      </p>
      <label className="mt-4 flex items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={cic}
          onChange={(e) => setCic(e.target.checked)}
          className="h-4 w-4 accent-brand"
        />{' '}
        Đồng ý tra cứu thông tin tín dụng CIC
      </label>
      <label className="mt-2 flex items-center gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={customerData}
          onChange={(e) => setCustomerData(e.target.checked)}
          className="h-4 w-4 accent-brand"
        />{' '}
        Đồng ý sử dụng dữ liệu tài khoản, công nợ, hoá đơn
      </label>
      <button
        type="button"
        disabled={!cic || !customerData || consent.isPending}
        onClick={() => consent.mutate({ ...path, body: { cic, customer_data: customerData } })}
        className="btn btn-primary mt-5"
      >
        Ghi nhận đồng ý và chạy phân tích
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

function KpiCards({ cash }: { cash: CashView }) {
  const open = useUi((s) => s.openEvidence);
  const kpis = [
    {
      label: 'Thâm hụt thực tế',
      figure: <Vnd value={cash.factual_deficit} />,
      note: 'Số dư thấp nhất dưới 0, theo Phụ lục A',
      ev: cash.evidence.C02,
      icon: 'deficit',
    },
    {
      label: 'Mức đệm an toàn',
      figure: <Vnd value={cash.buffer} />,
      note: 'Phương pháp của đội, tách khỏi thâm hụt',
      ev: cash.evidence.C03,
      icon: 'buffer',
    },
    {
      label: 'Nhu cầu vốn',
      figure: <Vnd value={cash.need} />,
      note: 'Để số dư thấp nhất không dưới mức đệm',
      ev: cash.evidence.C04,
      icon: 'need',
    },
    {
      label: 'Tuần bắt đầu âm',
      figure: cash.first_negative_week ? `Tuần ${cash.first_negative_week}` : 'Không âm',
      note: `${cash.negative_weeks} tuần âm · thấp nhất tuần ${cash.lowest_week}`,
      ev: cash.evidence.C02,
      icon: 'week',
    },
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {kpis.map((k) => (
        <button
          key={k.label}
          type="button"
          onClick={() => k.ev && open(k.ev)}
          className="card group flex flex-col p-5 text-left transition-colors hover:border-line-strong"
        >
          <p className="flex items-center gap-2.5 text-sm text-ink-muted">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-sand text-ink-soft">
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
            {k.label}
          </p>
          <p className="mt-3 text-[1.75rem] leading-tight text-ink">{k.figure}</p>
          <p className="mt-1 flex-1 text-xs text-ink-muted">{k.note}</p>
          <span className="mt-4 self-start font-mono text-[11px] text-ink-faint group-hover:text-brand">{k.ev} ↗</span>
        </button>
      ))}
    </div>
  );
}

function CashChart({ cash }: { cash: CashView }) {
  return (
    <>
      <div className="flex items-center justify-between">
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
      <div className="mt-3 h-72">
        <ResponsiveContainer>
          <LineChart data={cash.weeks} margin={{ top: 16, right: 24, left: 8 }}>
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
                border: '1px solid rgba(0,0,0,0.08)',
                background: '#f8f6f1',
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
    <div className="mt-5">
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
      <ul className="mt-3 divide-y divide-line rounded-xl border border-line text-sm">
        {cash.negative_stretches.map((s) => {
          const from = weekOf(s.from_week);
          const to = weekOf(s.to_week);
          return (
            <li key={s.from_week} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5">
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
