import { listCasesOptions } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { formatDate } from '../format';

const SCOPE_LABELS: Record<string, string> = { thi_truong: 'Thị trường', chi_vpbank: 'Chỉ VPBank' };
const SCOPE_DOTS: Record<string, string> = { thi_truong: 'bg-ink-faint', chi_vpbank: 'bg-brand' };

export function CaseListPage({ q }: { q: string }) {
  const navigate = useNavigate();
  const cases = useQuery({
    ...listCasesOptions({ query: { q, limit: 50 } }),
    placeholderData: keepPreviousData,
    staleTime: Infinity, // the case list comes from the read-only data package
  });
  const th = 'eyebrow px-4 py-3 text-left';

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-3xl">Hồ sơ khách hàng</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Doanh nghiệp SME trong bộ dữ liệu sandbox · chọn một hồ sơ để phân tích
          </p>
        </div>
        <label className="relative w-80">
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
            className="field rounded-full pl-10"
          />
        </label>
      </div>
      <div className="card mt-6 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className={th}>Mã</th>
              <th className={th}>Doanh nghiệp</th>
              <th className={th}>Ngành</th>
              <th className={th}>Phạm vi</th>
              <th className={th}>Ngày chi trọng yếu</th>
            </tr>
          </thead>
          <tbody>
            {cases.data?.map((c) => (
              <tr
                key={c.sme_id}
                className="border-t border-line transition-colors first:border-t-0 hover:bg-paper-sunken"
              >
                <td className="px-4 py-2.5">
                  <Link
                    to="/cases/$smeId"
                    params={{ smeId: c.sme_id }}
                    className="font-mono text-xs font-medium text-ink underline decoration-ink-faint decoration-dotted underline-offset-4 hover:decoration-ink"
                  >
                    {c.sme_id}
                  </Link>
                </td>
                <td className="px-4 py-2.5 font-medium">{c.ten_doanh_nghiep}</td>
                <td className="px-4 py-2.5">
                  <span className="chip">{c.nganh}</span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-2 text-ink-soft">
                    <span className={`dot ${SCOPE_DOTS[c.pham_vi_tu_van] ?? 'bg-ink-faint'}`} />
                    {SCOPE_LABELS[c.pham_vi_tu_van] ?? c.pham_vi_tu_van}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-ink-soft tabular-nums">
                  {c.ngay_chi_trong_yeu ? formatDate(c.ngay_chi_trong_yeu) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {cases.data?.length === 0 && <p className="px-4 py-6 text-sm text-ink-muted">Không có hồ sơ nào khớp.</p>}
      </div>
    </section>
  );
}
