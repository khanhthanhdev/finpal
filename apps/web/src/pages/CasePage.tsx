import { type CashView, type DemoUser, getAuditOptions, getCaseOptions, recordConsentMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
import { formatDate, formatVnd, STATE_LABELS, shortVnd } from '../format';
import { useUi } from '../store';
import { BADGE_TONES, CHART_COLORS, STATE_TONES } from '../tokens';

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

  if (detail.isPending) return <p className="text-slate-500">Đang tải…</p>;
  if (detail.isError) return <p className="text-red-600">{errorText(detail.error)}</p>;
  const { summary, state, allowed_events, cash, evaluation, conversation } = detail.data;
  // The assistant tab exists only while the API allows this user to ask.
  const canAsk = allowed_events.includes('ask');
  const tabs = TABS.filter(([id]) => id !== 'assistant' || canAsk);
  const tab = selected === 'assistant' && !canAsk ? 'cash' : selected;

  const header = (
    <header className="flex items-start justify-between">
      <div>
        <p className="font-mono text-sm text-slate-500">{summary.sme_id}</p>
        <h1 className="text-xl font-semibold tracking-tight">{summary.ten_doanh_nghiep}</h1>
        <p className="text-sm text-slate-500">
          {summary.loai_hinh} · {summary.nganh} · ngày chi trọng yếu {summary.ngay_chi_trong_yeu || 'không có'}
        </p>
      </div>
      <div className="flex gap-2 text-sm">
        <span className={`rounded-full px-3 py-1 ${BADGE_TONES.neutral}`}>
          {summary.pham_vi_tu_van === 'chi_vpbank' ? 'Chỉ VPBank' : 'Thị trường'}
        </span>
        <span className={`rounded-full px-3 py-1 ${BADGE_TONES[STATE_TONES[state] ?? 'neutral']}`}>
          {STATE_LABELS[state] ?? state}
        </span>
      </div>
    </header>
  );

  if (me.role === 'khach_hang')
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        {header}
        <CustomerView detail={detail.data} />
      </div>
    );

  return (
    <div className="space-y-5">
      {header}
      {allowed_events.includes('record_consent') && <ConsentCard smeId={smeId} />}
      {evaluation && <VerdictBar evaluation={evaluation} />}
      {cash && <KpiCards cash={cash} />}
      {cash && evaluation ? (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div role="tablist" className="flex gap-1 border-b border-slate-200 px-3 pt-2 text-sm">
              {tabs.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`-mb-px border-b-2 px-3 py-2 ${tab === id ? 'border-emerald-700 font-medium text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="p-4">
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
        <section className="rounded-xl border border-slate-200 bg-white p-4">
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
    <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
      <h2 className="font-semibold">Ghi nhận đồng ý của khách hàng</h2>
      <p className="mt-1 text-sm text-slate-600">
        Bắt buộc trước khi tra cứu CIC và phân tích dữ liệu khách hàng (giả định đã có trong sandbox).
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={cic} onChange={(e) => setCic(e.target.checked)} /> Đồng ý tra cứu thông tin tín
        dụng CIC
      </label>
      <label className="mt-1 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={customerData} onChange={(e) => setCustomerData(e.target.checked)} /> Đồng ý sử
        dụng dữ liệu tài khoản, công nợ, hoá đơn
      </label>
      <button
        type="button"
        disabled={!cic || !customerData || consent.isPending}
        onClick={() => consent.mutate({ ...path, body: { cic, customer_data: customerData } })}
        className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        Ghi nhận đồng ý và chạy phân tích
      </button>
      {consent.isError && <p className="mt-2 text-sm text-red-600">{errorText(consent.error)}</p>}
    </section>
  );
}

function KpiCards({ cash }: { cash: CashView }) {
  const open = useUi((s) => s.openEvidence);
  const kpis = [
    {
      label: 'Thâm hụt thực tế',
      value: formatVnd(cash.factual_deficit),
      note: 'Số dư thấp nhất dưới 0, theo Phụ lục A',
      ev: cash.evidence.C02,
    },
    {
      label: 'Mức đệm an toàn',
      value: formatVnd(cash.buffer),
      note: 'Phương pháp của đội, tách khỏi thâm hụt',
      ev: cash.evidence.C03,
    },
    {
      label: 'Nhu cầu vốn',
      value: formatVnd(cash.need),
      note: 'Để số dư thấp nhất không dưới mức đệm',
      ev: cash.evidence.C04,
    },
    {
      label: 'Tuần bắt đầu âm',
      value: cash.first_negative_week ? `Tuần ${cash.first_negative_week}` : 'Không âm',
      note: `${cash.negative_weeks} tuần âm · thấp nhất tuần ${cash.lowest_week}`,
      ev: cash.evidence.C02,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kpis.map((k) => (
        <button
          key={k.label}
          type="button"
          onClick={() => k.ev && open(k.ev)}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-500"
        >
          <p className="text-xs text-slate-500">{k.label}</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{k.value}</p>
          <p className="mt-1 text-xs text-slate-400">{k.note}</p>
          <p className="mt-2 font-mono text-[11px] text-emerald-700">{k.ev} ↗</p>
        </button>
      ))}
    </div>
  );
}

function CashChart({ cash }: { cash: CashView }) {
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Số dư cuối tuần, 26 tuần</h2>
        <p className="flex gap-4 text-xs text-slate-500">
          <span className="text-emerald-600">━ Số dư</span>
          <span className="text-amber-600">┅ Mức đệm {shortVnd(cash.buffer)}</span>
          <span className="text-red-600">━ Mức 0</span>
          {cash.negative_stretches.length > 0 && <span className="text-red-600">▮ Giai đoạn âm</span>}
        </p>
      </div>
      <div className="h-72">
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
              fontSize={12}
            />
            <YAxis tickFormatter={shortVnd} fontSize={12} width={70} />
            <Tooltip formatter={(value) => formatVnd(Number(value))} labelFormatter={(w) => `Tuần ${w}`} />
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

// Each run of negative weeks exactly as rule C02 reports it; the client only looks up the week dates.
function NegativeStretches({ cash }: { cash: CashView }) {
  const open = useUi((s) => s.openEvidence);
  if (cash.negative_stretches.length === 0) return null;
  const weekOf = (n: number) => cash.weeks.find((w) => w.week === n);
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Giai đoạn số dư âm ({cash.negative_stretches.length})
        </h3>
        <button
          type="button"
          onClick={() => cash.evidence.C02 && open(cash.evidence.C02)}
          className="font-mono text-[11px] text-emerald-700 hover:underline"
        >
          {cash.evidence.C02} ↗
        </button>
      </div>
      <ul className="mt-2 divide-y divide-red-100 rounded-lg border border-red-200 bg-red-50 text-sm">
        {cash.negative_stretches.map((s) => {
          const from = weekOf(s.from_week);
          const to = weekOf(s.to_week);
          return (
            <li key={s.from_week} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2">
              <span className="tabular-nums text-slate-700">
                Từ tuần {s.from_week}
                {from && ` (${formatDate(from.start)})`} đến{' '}
                {s.open_at_end ? (
                  <span className="font-medium text-red-700">còn âm đến hết kỳ</span>
                ) : (
                  <>
                    tuần {s.to_week}
                    {to && ` (${formatDate(to.end)})`}
                  </>
                )}
              </span>
              <span className="tabular-nums text-red-700">Thấp nhất {formatVnd(s.lowest)}</span>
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
      <h2 className="text-sm font-semibold">Nhật ký kiểm toán</h2>
      {audit.data?.length === 0 && <p className="mt-2 text-sm text-slate-500">Chưa có sự kiện.</p>}
      <ol className="mt-2 space-y-1 font-mono text-xs">
        {audit.data?.map((e) => (
          <li key={e.seq} className={e.accepted ? 'text-slate-700' : 'text-red-600'}>
            #{e.seq} {e.recorded_at.slice(0, 19)} · {e.event} · {e.actor} ({e.role}) · {e.from_state} → {e.to_state}
            {!e.accepted && ` · từ chối: ${String(e.detail.reason)}`}
          </li>
        ))}
      </ol>
    </>
  );
}
