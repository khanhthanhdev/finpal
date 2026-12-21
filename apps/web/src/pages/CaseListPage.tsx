import { getQueueOptions, listCasesOptions, type QueueItem } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { errorText } from '../caseCache';
import { formatDate, OUTCOME_LABELS, SCOPE_LABELS, STATE_LABELS, TASK_LABELS } from '../format';
import { OUTCOME_TONES } from '../tokens';
import { Button, buttonClass } from '../ui/Button';
import { Card } from '../ui/Card';
import { cx } from '../ui/cx';
import { Input } from '../ui/Input';
import { SearchIcon } from './AppLayout';
import { ConsentCard } from './CasePage';

const SCOPE_DOTS: Record<string, string> = { thi_truong: 'bg-ink-faint', chi_vpbank: 'bg-brand' };

export function CaseListPage({ q }: { q: string }) {
  const navigate = useNavigate();
  const [scope, setScope] = useState('');
  const [state, setState] = useState('');
  // The API returns at most 50 matches, so every filter goes to the API, not here.
  const cases = useQuery({
    ...listCasesOptions({ query: { q, scope, state, limit: 50 } }),
    placeholderData: keepPreviousData,
    // The data package is read-only, but the state filter reads the case log, which changes.
    staleTime: state ? 0 : Infinity,
  });
  const rows = cases.data ?? [];
  const th = 'eyebrow px-5 py-3.5 text-left';
  const td = 'px-5 py-4 align-middle';

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-page lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">Khách hàng doanh nghiệp SME</p>
          <h1 className="mt-3 text-display-md sm:text-display-lg">Hồ sơ cần xử lý</h1>
          <p className="mt-3 text-body text-ink-soft">
            Hồ sơ đang chờ xử lý, sau đó là toàn bộ hồ sơ trong dữ liệu thử nghiệm
          </p>
        </div>
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Tìm hồ sơ</span>
          <Input
            icon={<SearchIcon className="h-4 w-4" />}
            value={q}
            onChange={(e) => navigate({ to: '/cases', search: { q: e.target.value }, replace: true })}
            placeholder="Tìm theo mã hoặc tên doanh nghiệp"
            className="pr-9"
          />
          {q && (
            <button
              type="button"
              onClick={() => navigate({ to: '/cases', search: { q: '' }, replace: true })}
              aria-label="Xóa từ khóa"
              title="Xóa từ khóa"
              className="absolute top-1/2 right-2.5 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-chip text-xs text-ink-muted hover:bg-sand hover:text-ink"
            >
              ×
            </button>
          )}
        </label>
      </div>

      <RmQueue />

      <Card padding="none" className="mt-gutter overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
          <h2 className="section-title flex-1">Tất cả hồ sơ</h2>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="Lọc theo phạm vi"
            className="rounded-chip border border-line bg-paper px-3 py-1.5 text-label text-ink"
          >
            <option value="">Mọi phạm vi</option>
            {Object.entries(SCOPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={state}
            onChange={(e) => setState(e.target.value)}
            aria-label="Lọc theo trạng thái"
            className="rounded-chip border border-line bg-paper px-3 py-1.5 text-label text-ink"
          >
            <option value="">Mọi trạng thái</option>
            {Object.entries(STATE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {cases.isError ? (
          <p className="px-5 py-6 text-label text-rose-ink">{errorText(cases.error)}</p>
        ) : (
          // relative: the screen-reader text inside is placed against the scroll box, not the page, so it never
          // widens the page on a phone.
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[40rem] text-label">
              <thead className="border-b border-line">
                <tr>
                  <th className={th}>Mã hồ sơ</th>
                  <th className={th}>Doanh nghiệp</th>
                  <th className={th}>Ngành</th>
                  <th className={th}>Phạm vi</th>
                  <th className={th}>Ngày chi trọng yếu</th>
                  <th className="w-12 px-5 py-3.5">
                    <span className="sr-only">Mở</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cases.isPending && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-label text-ink-muted">
                      Đang tải danh sách hồ sơ…
                    </td>
                  </tr>
                )}
                {rows.map((c) => (
                  <tr
                    key={c.sme_id}
                    className="group border-t border-line transition-colors first:border-t-0 hover:bg-paper-sunken"
                  >
                    <td className={td}>
                      <Link
                        to="/cases/$smeId"
                        params={{ smeId: c.sme_id }}
                        className="text-caption text-ink-muted group-hover:text-brand"
                      >
                        {c.sme_id}
                      </Link>
                    </td>
                    <td className={td}>
                      <Link to="/cases/$smeId" params={{ smeId: c.sme_id }} className="block">
                        <span className="block font-medium text-ink group-hover:text-brand">{c.ten_doanh_nghiep}</span>
                        <span className="mt-0.5 block text-caption text-ink-muted">{c.loai_hinh}</span>
                      </Link>
                    </td>
                    <td className={`${td} text-caption text-ink-soft`}>{c.nganh}</td>
                    <td className={td}>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-soft">
                        <span className={`dot ${SCOPE_DOTS[c.pham_vi_tu_van] ?? 'bg-ink-faint'}`} />
                        {SCOPE_LABELS[c.pham_vi_tu_van] ?? c.pham_vi_tu_van}
                      </span>
                    </td>
                    <td className={`${td} text-ink-soft tabular-nums`}>
                      {c.ngay_chi_trong_yeu ? formatDate(c.ngay_chi_trong_yeu) : '—'}
                    </td>
                    <td className={`${td} text-right`}>
                      <Link
                        to="/cases/$smeId"
                        params={{ smeId: c.sme_id }}
                        aria-label={`Mở hồ sơ ${c.sme_id}`}
                        className={buttonClass({ variant: 'ghost', size: 'icon' })}
                      >
                        →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!cases.isPending && rows.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-10 text-label text-ink-muted">
                <span>Không có hồ sơ nào khớp với từ khóa.</span>
                {q && (
                  <Button size="sm" onClick={() => navigate({ to: '/cases', search: { q: '' }, replace: true })}>
                    Xóa từ khóa
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}

// The queue's counts as the RM reads them: what waits on the RM, and where to go for it.
const COUNT_LABELS: Record<string, readonly [string, string]> = {
  duyet: ['Chờ duyệt', 'Bản tư vấn cần RM duyệt'],
  gui: ['Chờ gửi khách', 'Bản đã duyệt, chưa gửi'],
  xac_minh: ['Giấy tờ chờ xác minh', 'Khách đã báo có, RM chưa ghi kết quả'],
  nhap_eta: ['Cần ngày phản hồi', 'Chưa có ngày bộ phận tín dụng dự kiến phản hồi'],
  xac_nhan_gia_han: ['Chờ nhà cung cấp', 'Chưa ghi phản hồi của nhà cung cấp về gia hạn'],
  xac_nhan_thu_som: ['Chờ người mua', 'Chưa ghi phản hồi của người mua về trả sớm'],
  ban_giao: ['Sẵn sàng chuyển thẩm định', 'Đủ ba điều kiện chuyển'],
  ra_lai: ['Cần rà soát lại', 'Thông tin đổi sau khi chuyển thẩm định'],
  soan: ['Cần soạn lại', 'Yêu cầu trợ lý AI soạn bản tư vấn'],
  soan_lai: ['Soạn lại theo phương án mới', 'Đối tác đồng ý sau khi đã soạn'],
};

/** UC-01: the RM opens a case for a customer who consented on paper or by phone, by its SME id. */
function OpenCase() {
  const [smeId, setSmeId] = useState('');
  const navigate = useNavigate();
  const id = smeId.trim().toUpperCase();
  const valid = /^SME\d{4}$/.test(id);
  return (
    <Card>
      <p className="eyebrow">Mở hồ sơ mới</p>
      <h2 className="mt-2 text-title">Ghi đồng ý và chạy phân tích</h2>
      <label className="mt-4 block">
        <span className="text-caption text-ink-muted">Mã SME</span>
        <Input value={smeId} onChange={(e) => setSmeId(e.target.value)} placeholder="SME0009" className="mt-1" />
      </label>
      {valid ? (
        <ConsentCard
          key={id}
          smeId={id}
          compact
          onDone={() => navigate({ to: '/cases/$smeId', params: { smeId: id } })}
        />
      ) : (
        <p className="mt-3 text-caption text-ink-muted">
          Nhập mã SME để ghi đồng ý khách đã ký ngoài hệ thống. Khách có tài khoản thì tự đồng ý trên cổng khách hàng.
        </p>
      )}
      <p className="mt-4 text-caption text-ink-muted">Sau khi ghi đồng ý, hệ thống tự lập dự báo dòng tiền 26 tuần.</p>
    </Card>
  );
}

/** BR-32: the tasks of every case worked on, counted by kind, then one row per case with its next task. The API
 * lists the tasks nearest processing deadline (H01) first, so a case's first task is its next one. */
function RmQueue() {
  const queue = useQuery(getQueueOptions());
  if (!queue.data) return null;
  const { counts, outcomes, items, unreadable } = queue.data;
  const cases = new Map<string, { next: QueueItem; rest: QueueItem[] }>();
  for (const i of items) {
    const c = cases.get(i.sme_id);
    if (c) c.rest.push(i);
    else cases.set(i.sme_id, { next: i, rest: [] });
  }
  const th = 'eyebrow px-5 py-3.5 text-left';
  const td = 'px-5 py-4 align-top';
  return (
    <div className="mt-8 space-y-gutter">
      <div className="grid grid-cols-1 items-start gap-gutter xl:grid-cols-[minmax(0,1fr)_20rem]">
        {/* The counts as cells of one card. Each cell draws a hairline on its right and bottom edge; the card clips the
            ones on its outer edges, so only the lines between cells show, whatever the count. */}
        <div>
          <div className="grid grid-cols-2 overflow-hidden rounded-tile bg-paper shadow-tile 2xl:grid-cols-3">
            {Object.entries(counts).map(([kind, n]) => (
              <div key={kind} className={CELL}>
                <p className="eyebrow">{COUNT_LABELS[kind]?.[0] ?? TASK_LABELS[kind] ?? kind}</p>
                <p className="mt-1 text-display-sm tabular-nums">{n}</p>
                {COUNT_LABELS[kind] && <p className="mt-1 text-caption text-ink-muted">{COUNT_LABELS[kind][1]}</p>}
              </div>
            ))}
            {/* Counted by the API over every computed case, by the D02 conclusion; not a task. */}
            <div className={CELL}>
              <p className="eyebrow">Chưa đề xuất cho vay</p>
              <p className="mt-1 text-display-sm tabular-nums">{outcomes.khong_nen_vay_thieu_hut_co_cau ?? 0}</p>
              <p className="mt-1 text-caption text-ink-muted">Thiếu hụt kéo dài, chưa có nguồn trả nợ</p>
            </div>
          </div>
          {items.length === 0 && (
            <Card className="mt-gutter">
              <p className="text-label text-ink-muted">Không còn hồ sơ nào chờ xử lý.</p>
            </Card>
          )}
        </div>
        <OpenCase />
      </div>
      {cases.size > 0 && (
        <Card padding="none" className="overflow-hidden">
          <h2 className="section-title px-5 pt-5">Hồ sơ cần xử lý · {cases.size}</h2>
          <div className="relative overflow-x-auto">
            <table className="mt-2 w-full min-w-[52rem] table-fixed text-label">
              <thead className="border-b border-line">
                <tr>
                  <th className={`${th} w-[22%]`}>Hồ sơ</th>
                  <th className={`${th} w-[26%]`}>Kết luận</th>
                  <th className={`${th} w-[15%]`}>Trạng thái</th>
                  <th className={th}>Việc tiếp theo</th>
                  <th className={`${th} w-[9rem]`}>Hạn xử lý</th>
                </tr>
              </thead>
              <tbody>
                {[...cases.values()].map(({ next, rest }) => (
                  <tr key={next.sme_id} className="group border-t border-line first:border-t-0 hover:bg-paper-sunken">
                    <td className={td}>
                      <Link to="/cases/$smeId" params={{ smeId: next.sme_id }} className="block">
                        <span className="block font-medium text-ink group-hover:text-brand">
                          {next.ten_doanh_nghiep}
                        </span>
                        <span className="mt-0.5 block text-caption text-ink-muted">{next.sme_id}</span>
                      </Link>
                    </td>
                    <td className={td}>
                      {next.outcome ? (
                        <span
                          title={next.outcome_evidence_id ?? undefined}
                          className={cx(
                            'block border-l-2 pl-2.5 text-ink',
                            OUTCOME_BARS[OUTCOME_TONES[next.outcome] ?? 'neutral'],
                          )}
                        >
                          {OUTCOME_LABELS[next.outcome] ?? next.outcome}
                        </span>
                      ) : (
                        <span className="text-ink-muted">Chưa tính</span>
                      )}
                    </td>
                    {/* Plain text: when nearly every row waits on the RM, a coloured chip on each says nothing. */}
                    <td className={`${td} text-caption text-ink-soft`}>{STATE_LABELS[next.state] ?? next.state}</td>
                    <td className={td}>
                      <span className="block font-medium text-ink">
                        {next.text ?? (
                          <>
                            {TASK_LABELS[next.kind] ?? next.kind}
                            {next.item && <span className="font-mono text-xs text-ink-muted"> · {next.item}</span>}
                          </>
                        )}
                      </span>
                      {rest.length > 0 && (
                        <span className="mt-0.5 block text-caption text-ink-muted">
                          Sau đó: {rest.map((r) => TASK_LABELS[r.kind] ?? r.kind).join(', ')}
                        </span>
                      )}
                    </td>
                    <td className={`${td} whitespace-nowrap tabular-nums`}>
                      {next.processing_deadline ? (
                        <span className="font-medium text-ink" title={next.evidence_id ?? undefined}>
                          {formatDate(next.processing_deadline)}
                        </span>
                      ) : (
                        <span className="text-ink-muted">Chưa đặt</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {unreadable.length > 0 && (
        <p className="text-caption text-ink-muted">
          {unreadable.length} hồ sơ lập theo phiên bản quy tắc cũ, không mở lại được: {unreadable.join(', ')}.
        </p>
      )}
    </div>
  );
}

const CELL = 'p-tile shadow-[1px_1px_0_0_var(--color-line)]';

// The conclusion's colour as a thin bar beside its text, the same bar the case page's verdict card carries.
const OUTCOME_BARS: Record<string, string> = {
  danger: 'border-rose-ink',
  warn: 'border-butter-ink',
  neutral: 'border-ink',
  ok: 'border-ink',
  info: 'border-ink',
};
