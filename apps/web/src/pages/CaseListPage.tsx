import { getQueueOptions, listCasesOptions } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { errorText } from '../caseCache';
import { formatDate, STATE_LABELS, TASK_LABELS } from '../format';
import { STATE_DOTS } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button, buttonClass } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { SearchIcon } from './AppLayout';

const SCOPE_LABELS: Record<string, string> = { thi_truong: 'Thị trường', chi_vpbank: 'Chỉ VPBank' };
const SCOPE_DOTS: Record<string, string> = { thi_truong: 'bg-ink-faint', chi_vpbank: 'bg-brand' };

export function CaseListPage({ q }: { q: string }) {
  const navigate = useNavigate();
  // The API returns at most 50 matches, so any filter beyond the search text has to happen in the API, not here.
  const cases = useQuery({
    ...listCasesOptions({ query: { q, limit: 50 } }),
    placeholderData: keepPreviousData,
    staleTime: Infinity, // the case list comes from the read-only data package
  });
  const rows = cases.data ?? [];
  const th = 'eyebrow px-5 py-3.5 text-left';
  const td = 'px-5 py-4 align-middle';

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-page lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">Sandbox · Doanh nghiệp SME</p>
          <h1 className="mt-3 text-display-md sm:text-display-lg">Hồ sơ khách hàng</h1>
          <p className="mt-3 text-body text-ink-soft">
            Doanh nghiệp SME trong bộ dữ liệu sandbox · chọn một hồ sơ để phân tích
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

      <Card padding="none" className="mt-8 overflow-hidden">
        {cases.isError ? (
          <p className="px-5 py-6 text-label text-rose-ink">{errorText(cases.error)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-label">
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
                        className="font-mono text-xs font-medium text-ink underline decoration-ink-faint decoration-dotted underline-offset-4 group-hover:text-brand group-hover:decoration-brand"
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
                    <td className={td}>
                      <Badge>{c.nganh}</Badge>
                    </td>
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

/** BR-32: the tasks of every case worked on, counted by kind, the nearest processing deadline (H01) first. */
function RmQueue() {
  const queue = useQuery(getQueueOptions());
  if (!queue.data) return null;
  const { counts, items, unreadable } = queue.data;
  const next = items[0];
  return (
    <div className="mt-8 space-y-gutter">
      <div className="grid gap-gutter lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <p className="eyebrow">Việc tiếp theo</p>
          {next ? (
            <Link to="/cases/$smeId" params={{ smeId: next.sme_id }} className="group mt-3 block">
              <span className="block text-display-sm group-hover:text-brand">
                {TASK_LABELS[next.kind] ?? next.kind}
              </span>
              <span className="mt-1 block text-label text-ink-soft">
                {next.ten_doanh_nghiep} · <span className="font-mono text-xs">{next.sme_id}</span>
              </span>
              <span className="mt-3 block text-caption text-ink-muted">
                Hạn xử lý{' '}
                <span className="font-medium text-ink tabular-nums">
                  {next.processing_deadline ? formatDate(next.processing_deadline) : 'không có'}
                </span>
                {next.evidence_id && <span className="font-mono"> · {next.evidence_id}</span>}
              </span>
            </Link>
          ) : (
            <p className="mt-3 text-label text-ink-muted">Không còn việc nào chờ bạn.</p>
          )}
        </Card>
        <Card>
          <p className="eyebrow">Việc theo loại · {items.length}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(counts).map(([kind, n]) => (
              <Badge key={kind}>
                {TASK_LABELS[kind] ?? kind} <span className="font-mono">{n}</span>
              </Badge>
            ))}
            {items.length === 0 && <span className="text-label text-ink-muted">Hàng đợi trống.</span>}
          </div>
          {unreadable.length > 0 && (
            <p className="mt-3 text-caption text-ink-muted">
              {unreadable.length} hồ sơ ghi bằng bộ luật cũ không mở lại được: {unreadable.join(', ')}.
            </p>
          )}
        </Card>
      </div>
      {items.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <ul className="max-h-80 divide-y divide-line overflow-y-auto text-label">
            {items.map((i) => (
              <li key={`${i.sme_id}-${i.kind}-${i.item ?? ''}`}>
                <Link
                  to="/cases/$smeId"
                  params={{ smeId: i.sme_id }}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-paper-sunken"
                >
                  <span className="w-28 shrink-0 text-ink-soft tabular-nums">
                    {i.processing_deadline ? formatDate(i.processing_deadline) : '—'}
                  </span>
                  <span className="min-w-0 flex-1 font-medium text-ink">
                    {TASK_LABELS[i.kind] ?? i.kind}
                    {i.item && <span className="font-mono text-xs text-ink-muted"> · {i.item}</span>}
                  </span>
                  <span className="min-w-0 truncate text-ink-soft">{i.ten_doanh_nghiep}</span>
                  <span className="inline-flex items-center gap-1.5 text-caption text-ink-muted">
                    <span className={`dot ${STATE_DOTS[i.state] ?? 'bg-ink-faint'}`} />
                    {STATE_LABELS[i.state] ?? i.state}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
