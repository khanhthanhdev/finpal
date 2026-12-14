import { listCasesOptions } from '@h4b/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';

const SCOPE_LABELS: Record<string, string> = { thi_truong: 'Thị trường', chi_vpbank: 'Chỉ VPBank' };

export function CaseListPage({ q }: { q: string }) {
  const navigate = useNavigate();
  const cases = useQuery({
    ...listCasesOptions({ query: { q, limit: 50 } }),
    placeholderData: keepPreviousData,
    staleTime: Infinity, // the case list comes from the read-only data package
  });

  return (
    <section>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Hồ sơ khách hàng</h1>
        <input
          value={q}
          onChange={(e) => navigate({ to: '/cases', search: { q: e.target.value }, replace: true })}
          placeholder="Tìm theo mã hoặc tên doanh nghiệp"
          className="w-80 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <table className="mt-4 w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-sm">
        <thead className="bg-slate-100 text-left text-slate-600">
          <tr>
            <th className="px-4 py-2">Mã</th>
            <th className="px-4 py-2">Doanh nghiệp</th>
            <th className="px-4 py-2">Ngành</th>
            <th className="px-4 py-2">Phạm vi</th>
            <th className="px-4 py-2">Ngày chi trọng yếu</th>
          </tr>
        </thead>
        <tbody>
          {cases.data?.map((c) => (
            <tr key={c.sme_id} className="border-t border-slate-100 hover:bg-emerald-50">
              <td className="px-4 py-2 font-mono">
                <Link to="/cases/$smeId" params={{ smeId: c.sme_id }} className="text-emerald-700 hover:underline">
                  {c.sme_id}
                </Link>
              </td>
              <td className="px-4 py-2">{c.ten_doanh_nghiep}</td>
              <td className="px-4 py-2">{c.nganh}</td>
              <td className="px-4 py-2">{SCOPE_LABELS[c.pham_vi_tu_van] ?? c.pham_vi_tu_van}</td>
              <td className="px-4 py-2">{c.ngay_chi_trong_yeu || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
