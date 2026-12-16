import type { CaseDetail } from '@h4b/api-client';
import { OUTCOME_LABELS } from '../format';
import { BADGE_TONES, DOT_TONES, OUTCOME_TONES } from '../tokens';

// Shown until the API returns the approved advice, which carries the same notice.
const NOTICE =
  'Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng. Ngân hàng chưa thẩm định hay phê duyệt khoản vay nào.';

/** What the customer reads: the notice first, then only what the RM approved. */
export function CustomerView({ detail }: { detail: CaseDetail }) {
  const advice = detail.customer_advice;
  const tone = advice ? (OUTCOME_TONES[advice.outcome] ?? 'neutral') : 'neutral';

  return (
    <>
      <div className={`flex items-start gap-3 rounded-card p-4 text-sm ${BADGE_TONES.warn}`}>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="mt-0.5 h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 7v4M8 4.8v.4" strokeLinecap="round" />
        </svg>
        <p className="leading-relaxed">{advice?.notice ?? NOTICE}</p>
      </div>

      <section className="card p-6 text-sm sm:p-8">
        {advice ? (
          <>
            <p className="flex items-center gap-2 text-xs font-medium text-ink-muted">
              <span className={`dot ${DOT_TONES[tone]}`} />
              Khuyến nghị đã được RM duyệt
            </p>
            <h2 className="display mt-2 text-2xl">{OUTCOME_LABELS[advice.outcome] ?? advice.outcome}</h2>
            {advice.product_id && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper-sunken px-3.5 py-2.5 text-ink-soft">
                <span className="text-xs text-ink-muted">Sản phẩm được nêu:</span>
                <span className="chip font-mono font-medium">{advice.product_id}</span>
              </div>
            )}
            <p className="mt-5 whitespace-pre-line text-[15px] leading-7 text-ink-soft tabular-nums">
              {advice.advice ?? 'RM chưa gửi kèm phần diễn giải. Vui lòng liên hệ RM để được giải thích chi tiết.'}
            </p>
            {advice.missing_documents.length > 0 && (
              <div className="mt-6 rounded-xl border border-line bg-paper-sunken p-4">
                <h3 className="section-title">Giấy tờ cần bổ sung ({advice.missing_documents.length})</h3>
                <ul className="mt-3 space-y-1.5 text-ink-soft">
                  {advice.missing_documents.map((name) => (
                    <li key={name} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-butter-ink" aria-hidden="true" />
                      <span>{name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="py-4 text-center">
            <p className="font-medium text-ink">Hồ sơ chưa có khuyến nghị nào được RM duyệt.</p>
            <p className="mt-1 text-xs text-ink-muted">
              Vui lòng quay lại sau khi chuyên viên quản lý quan hệ khách hàng hoàn tất rà soát.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
