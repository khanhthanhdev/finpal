import { listCasesOptions } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { errorText } from '../caseCache';
import { formatDate } from '../format';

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
  const th = 'eyebrow px-4 py-3 text-left';

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-2xl sm:text-3xl">Hồ sơ khách hàng</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Doanh nghiệp SME trong bộ dữ liệu sandbox · chọn một hồ sơ để phân tích
          </p>
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="flex justify-end border-b border-line bg-paper px-4 py-3">
          <label className="relative w-full sm:w-80">
            <span className="sr-only">Tìm hồ sơ</span>
            <svg
              viewBox="0 0 16 16"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-faint"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5 14 14" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={(e) => navigate({ to: '/cases', search: { q: e.target.value }, replace: true })}
              placeholder="Tìm theo mã hoặc tên doanh nghiệp"
              className="field rounded-full pr-9 pl-10"
            />
            {q && (
              <button
                type="button"
                onClick={() => navigate({ to: '/cases', search: { q: '' }, replace: true })}
                aria-label="Xóa từ khóa"
                title="Xóa từ khóa"
                className="absolute top-1/2 right-2.5 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full text-xs text-ink-muted hover:bg-sand hover:text-ink"
              >
                ×
              </button>
            )}
          </label>
        </div>

        {cases.isError ? (
          <p className="px-4 py-6 text-sm text-rose-ink">{errorText(cases.error)}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-paper-sunken/60">
                <tr>
                  <th className={th}>Mã hồ sơ</th>
                  <th className={th}>Doanh nghiệp</th>
                  <th className={th}>Ngành</th>
                  <th className={th}>Phạm vi</th>
                  <th className={th}>Ngày chi trọng yếu</th>
                  <th className="w-10 px-4 py-3">
                    <span className="sr-only">Mở</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cases.isPending && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-muted">
                      Đang tải danh sách hồ sơ…
                    </td>
                  </tr>
                )}
                {rows.map((c) => (
                  <tr
                    key={c.sme_id}
                    className="group border-t border-line transition-colors first:border-t-0 hover:bg-paper-sunken"
                  >
                    <td className="px-4 py-3 align-middle">
                      <Link
                        to="/cases/$smeId"
                        params={{ smeId: c.sme_id }}
                        className="font-mono text-xs font-medium text-ink underline decoration-ink-faint decoration-dotted underline-offset-4 group-hover:text-brand group-hover:decoration-brand"
                      >
                        {c.sme_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <Link to="/cases/$smeId" params={{ smeId: c.sme_id }} className="block">
                        <span className="block font-medium text-ink group-hover:text-brand">{c.ten_doanh_nghiep}</span>
                        <span className="mt-0.5 block text-xs text-ink-muted">{c.loai_hinh}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <span className="chip">{c.nganh}</span>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-soft">
                        <span className={`dot ${SCOPE_DOTS[c.pham_vi_tu_van] ?? 'bg-ink-faint'}`} />
                        {SCOPE_LABELS[c.pham_vi_tu_van] ?? c.pham_vi_tu_van}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle text-ink-soft tabular-nums">
                      {c.ngay_chi_trong_yeu ? formatDate(c.ngay_chi_trong_yeu) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right align-middle">
                      <Link
                        to="/cases/$smeId"
                        params={{ smeId: c.sme_id }}
                        aria-label={`Mở hồ sơ ${c.sme_id}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-faint transition-colors group-hover:bg-sand group-hover:text-ink"
                      >
                        ›
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!cases.isPending && rows.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm text-ink-muted">
                <span>Không có hồ sơ nào khớp với từ khóa.</span>
                {q && (
                  <button
                    type="button"
                    onClick={() => navigate({ to: '/cases', search: { q: '' }, replace: true })}
                    className="btn btn-secondary py-1.5 text-xs"
                  >
                    Xóa từ khóa
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
