import type { CaseDetail } from '@h4b/api-client';
import { OUTCOME_LABELS } from '../format';
import { BADGE_TONES } from '../tokens';

// Shown until the API returns the approved advice, which carries the same notice.
const NOTICE =
  'Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng. Ngân hàng chưa thẩm định hay phê duyệt khoản vay nào.';

/** What the customer reads: the notice first, then only what the RM approved. */
export function CustomerView({ detail }: { detail: CaseDetail }) {
  const advice = detail.customer_advice;
  return (
    <>
      <p className={`rounded-card p-4 text-sm ${BADGE_TONES.warn}`}>{advice?.notice ?? NOTICE}</p>
      <section className="card p-6 text-sm">
        {advice ? (
          <>
            <p className="eyebrow">Khuyến nghị đã được RM duyệt</p>
            <h2 className="display mt-2 text-2xl">{OUTCOME_LABELS[advice.outcome] ?? advice.outcome}</h2>
            {advice.product_id && (
              <p className="mt-2 text-ink-soft">
                Sản phẩm được nêu: <span className="chip font-mono">{advice.product_id}</span>
              </p>
            )}
            <p className="mt-4 text-[15px] leading-7 text-ink-soft tabular-nums">
              {advice.advice ?? 'RM chưa gửi kèm phần diễn giải. Vui lòng liên hệ RM để được giải thích chi tiết.'}
            </p>
            {advice.missing_documents.length > 0 && (
              <>
                <h3 className="section-title mt-6">Giấy tờ cần bổ sung</h3>
                <ul className="mt-2 list-disc pl-5 text-ink-soft">
                  {advice.missing_documents.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        ) : (
          <p>Hồ sơ chưa có khuyến nghị nào được RM duyệt.</p>
        )}
      </section>
    </>
  );
}
