import {
  type CaseDetail,
  type CashView,
  type DemoUser,
  getAuditOptions,
  getAuditQueryKey,
  getCaseOptions,
  getCaseQueryKey,
  recordConsentMutation,
  requestDraftMutation,
} from '@h4b/api-client';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { formatVnd, STATE_LABELS, shortVnd } from '../format';
import { useUi } from '../store';

const errorText = (e: unknown) => String((e as { detail?: unknown } | null)?.detail ?? e);

export function CasePage({ smeId, me }: { smeId: string; me: DemoUser }) {
  const path = { path: { sme_id: smeId } };
  const detail = useQuery(getCaseOptions(path));
  const staff = me.role !== 'khach_hang';

  if (detail.isPending) return <p className="text-slate-500">Đang tải…</p>;
  if (detail.isError) return <p className="text-red-600">{errorText(detail.error)}</p>;
  const { summary, state, allowed_events, cash } = detail.data;

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between">
        <div>
          <p className="font-mono text-sm text-slate-500">{summary.sme_id}</p>
          <h1 className="text-xl font-semibold">{summary.ten_doanh_nghiep}</h1>
          <p className="text-sm text-slate-500">
            {summary.loai_hinh} · {summary.nganh} · ngày chi trọng yếu {summary.ngay_chi_trong_yeu || 'không có'}
          </p>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-800">
          {STATE_LABELS[state] ?? state}
        </span>
      </header>

      {allowed_events.includes('record_consent') && <ConsentCard smeId={smeId} />}
      {!staff && <CustomerNotice />}
      {cash && <CashSection cash={cash} />}
      {staff && <DraftSection smeId={smeId} detail={detail.data} />}
      {staff && <AuditLog smeId={smeId} />}
      {staff && <EvidenceDrawer smeId={smeId} />}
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
        className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        Ghi nhận đồng ý và chạy phân tích
      </button>
      {consent.isError && <p className="mt-2 text-sm text-red-600">{errorText(consent.error)}</p>}
    </section>
  );
}

// A successful change returns the new case, so it goes straight into the cache; a failed one is refetched.
// The audit log changes either way.
const refreshCase = (queryClient: QueryClient, smeId: string, data: CaseDetail | undefined) => {
  const path = { path: { sme_id: smeId } };
  if (data) queryClient.setQueryData(getCaseQueryKey(path), data);
  return Promise.all([
    data ? null : queryClient.invalidateQueries({ queryKey: getCaseQueryKey(path) }),
    queryClient.invalidateQueries({ queryKey: getAuditQueryKey(path) }),
  ]);
};

const CHECK_LABELS: Record<string, string> = {
  O01: 'Mọi con số có bằng chứng',
  O02: 'Đúng kết luận và phạm vi',
  O03: 'Khoản vay nêu nguồn trả nợ',
  O04: 'Không ngụ ý đã duyệt vay',
  O05: 'Nêu phương án VPBank khi cần',
  O06: 'Đã che dữ liệu cá nhân',
  O07: 'Nêu hành động không vay',
  O08: 'Không dùng tiền vay trả nợ cũ',
};

function DraftSection({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const open = useUi((s) => s.openEvidence);
  const queryClient = useQueryClient();
  const redraft = useMutation({
    ...requestDraftMutation(),
    onSettled: (data) => refreshCase(queryClient, smeId, data),
  });
  const { draft, checks, tables_only, can_request_draft } = detail;
  if (!draft && !tables_only && !can_request_draft) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Bản nháp khuyến nghị của agent</h2>
        {draft && (
          <span className="font-mono text-[11px] text-slate-500">
            {String(draft.model.name)} · {String(draft.model.prompt_version)}
          </span>
        )}
      </div>
      {draft && (
        <p className="mt-3 leading-7">
          {draft.segments.map((s, i) => {
            const id = s.evidence_id;
            return id ? (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: a draft's segments are fixed and never reorder
                key={i}
                type="button"
                title={id}
                onClick={() => open(id)}
                className="rounded bg-emerald-50 px-1 font-medium text-emerald-800 underline decoration-dotted underline-offset-4 hover:bg-emerald-100"
              >
                {s.text}
              </button>
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: as above
              <span key={i}>{s.text}</span>
            );
          })}
        </p>
      )}
      {tables_only && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Bản nháp của agent không qua kiểm tra sau số lần cho phép. RM xem trực tiếp bảng số liệu của engine ở trên.
        </p>
      )}
      {checks.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2 text-xs">
          {checks.map((c) => (
            <li
              key={c.rule_id}
              title={c.detail}
              className={`rounded-full px-2.5 py-1 ${c.passed ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}
            >
              {c.passed ? '✓' : '✗'} {c.rule_id} {CHECK_LABELS[c.rule_id] ?? ''}
            </li>
          ))}
        </ul>
      )}
      {can_request_draft && (
        <button
          type="button"
          disabled={redraft.isPending}
          onClick={() => redraft.mutate({ path: { sme_id: smeId } })}
          className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Yêu cầu agent soạn lại
        </button>
      )}
      {redraft.isError && <p className="mt-2 text-sm text-red-600">{errorText(redraft.error)}</p>}
    </section>
  );
}

function CustomerNotice() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
      <p>Hồ sơ chưa có khuyến nghị nào được RM duyệt.</p>
      <p className="mt-2 text-slate-500">
        Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng. Ngân hàng chưa thẩm định hay phê duyệt khoản vay
        nào.
      </p>
    </section>
  );
}

function CashSection({ cash }: { cash: CashView }) {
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
    <section className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => k.ev && open(k.ev)}
            className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-500"
          >
            <p className="text-xs text-slate-500">{k.label}</p>
            <p className="mt-1 text-lg font-semibold">{k.value}</p>
            <p className="mt-1 text-xs text-slate-400">{k.note}</p>
            <p className="mt-2 font-mono text-[11px] text-emerald-700">{k.ev} ↗</p>
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Số dư cuối tuần, 26 tuần</h2>
          <p className="flex gap-4 text-xs text-slate-500">
            <span className="text-emerald-600">━ Số dư</span>
            <span className="text-amber-600">┅ Mức đệm {shortVnd(cash.buffer)}</span>
            <span className="text-red-600">━ Mức 0</span>
          </p>
        </div>
        <div className="h-72">
          <ResponsiveContainer>
            <LineChart data={cash.weeks} margin={{ top: 16, right: 24, left: 8 }}>
              <CartesianGrid stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="week" tickFormatter={(w) => `T${w}`} fontSize={12} />
              <YAxis tickFormatter={shortVnd} fontSize={12} width={70} />
              <Tooltip formatter={(value) => formatVnd(Number(value))} labelFormatter={(w) => `Tuần ${w}`} />
              <ReferenceLine y={0} stroke="#dc2626" />
              <ReferenceLine y={cash.buffer} stroke="#d97706" strokeDasharray="6 4" />
              <Line
                dataKey="balance"
                name="Số dư"
                stroke="#059669"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}

function AuditLog({ smeId }: { smeId: string }) {
  const audit = useQuery(getAuditOptions({ path: { sme_id: smeId } }));
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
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
    </section>
  );
}
