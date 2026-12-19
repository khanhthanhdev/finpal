import type { CaseDetail } from '@h4b/api-client';
import type { ReactNode } from 'react';
import { OUTCOME_LABELS } from '../format';
import { BADGE_TONES, DOT_TONES, OUTCOME_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { Figures } from './Figures';

// Shown until the API returns the advice the RM sent, which carries the same notice.
const NOTICE =
  'Đây là khuyến nghị tư vấn, không phải quyết định cấp tín dụng. Ngân hàng chưa thẩm định hay phê duyệt khoản vay nào.';

// What each engine outcome means for the customer, and the next step it asks of them. Plain words only:
// every figure stays in the RM-approved text below, which the engine filled in.
const OUTCOME_GUIDE: Record<string, { meaning: string; next: string }> = {
  khong_can_von: {
    meaning: 'Dòng tiền dự báo đủ cho các khoản chi sắp tới. Doanh nghiệp chưa cần vay thêm.',
    next: 'Tiếp tục theo dõi dòng tiền và báo RM khi kế hoạch thu chi thay đổi.',
  },
  tai_tro_thieu_hut: {
    meaning: 'Doanh nghiệp sẽ thiếu tiền trong một giai đoạn ngắn. Một khoản tài trợ phù hợp có thể bù phần thiếu này.',
    next: 'Trao đổi với RM về sản phẩm được nêu để bắt đầu lập hồ sơ.',
  },
  tai_tro_mot_phan_va_von_chu: {
    meaning: 'Khoản tài trợ phù hợp chỉ bù được một phần thiếu hụt. Phần còn lại cần đến từ vốn của doanh nghiệp.',
    next: 'Chuẩn bị nguồn vốn tự có cho phần còn lại, rồi trao đổi với RM về sản phẩm được nêu.',
  },
  xu_ly_truoc_khi_vay: {
    meaning: 'Doanh nghiệp cần xử lý một số điều kiện trước khi có thể lập hồ sơ vay.',
    next: 'Hoàn thiện các điều kiện và giấy tờ bên dưới, rồi liên hệ RM để xem xét lại.',
  },
  khong_nen_vay_khong_nguon_tra_no: {
    meaning: 'Chưa xác định được nguồn tiền để trả khoản vay, nên vay lúc này có rủi ro cho doanh nghiệp.',
    next: 'Trao đổi với RM về các cách giảm nhu cầu vốn không cần vay, như giãn hạn thanh toán hay thu tiền sớm.',
  },
  khong_nen_vay_thieu_hut_co_cau: {
    meaning: 'Thiếu hụt kéo dài, không chỉ là chênh lệch thời điểm thu chi. Vay ngắn hạn không giải quyết được.',
    next: 'Trao đổi với RM về việc cân đối lại chi phí, vốn chủ sở hữu hoặc kế hoạch kinh doanh.',
  },
  chua_du_nguon_tin_dung: {
    meaning: 'Chưa có sản phẩm tín dụng nào phủ đủ nhu cầu của doanh nghiệp vào lúc này.',
    next: 'Trao đổi với RM về các phương án thay thế và các hành động không cần vay.',
  },
};

/** What the customer reads: the conclusion first, then what to do, then the RM-approved explanation. */
export function CustomerView({ detail }: { detail: CaseDetail }) {
  const advice = detail.customer_advice;
  if (!advice) return <Pending />;

  const tone = OUTCOME_TONES[advice.outcome] ?? 'neutral';
  const guide = OUTCOME_GUIDE[advice.outcome];
  const docs = advice.missing_documents;

  return (
    <>
      <Card padding="none" className="overflow-hidden">
        <div className={`px-tile py-8 sm:px-tile-lg sm:py-10 ${BADGE_TONES[tone]}`}>
          <p className="eyebrow flex items-center gap-2 text-current">
            <span className={`dot ${DOT_TONES[tone]}`} />
            Kết luận cho doanh nghiệp
          </p>
          <h2 className="mt-4 text-display-md text-ink sm:text-display-lg">
            {OUTCOME_LABELS[advice.outcome] ?? advice.outcome}
          </h2>
          {guide && <p className="mt-4 max-w-2xl text-body text-ink-soft">{guide.meaning}</p>}
        </div>
        {advice.product_id && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-tile py-4 text-label sm:px-tile-lg">
            <span className="text-ink-muted">Sản phẩm được đề xuất</span>
            <Badge mono>{advice.product_id}</Badge>
          </div>
        )}
      </Card>

      <Card padding="lg">
        <h3 className="text-display-sm">Việc doanh nghiệp cần làm</h3>
        <ol className="mt-6 space-y-5">
          {docs.length > 0 && (
            <Step n={1} title={`Bổ sung ${docs.length} giấy tờ còn thiếu`}>
              <ul className="mt-2 space-y-1.5">
                {docs.map((name) => (
                  <li key={name} className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[1.5px] border-butter-ink/60"
                      aria-hidden="true"
                    />
                    <span>{name}</span>
                  </li>
                ))}
              </ul>
            </Step>
          )}
          {guide && (
            <Step n={docs.length > 0 ? 2 : 1} title="Bước tiếp theo">
              <p className="mt-1">{guide.next}</p>
            </Step>
          )}
          <Step n={(docs.length > 0 ? 1 : 0) + (guide ? 1 : 0) + 1} title="Liên hệ RM khi cần giải thích">
            <p className="mt-1">
              RM phụ trách sẽ giải thích chi tiết và hướng dẫn hồ sơ. Mọi khoản vay vẫn cần ngân hàng thẩm định.
            </p>
          </Step>
        </ol>
      </Card>

      <Card padding="lg">
        <h3 className="text-display-sm">Diễn giải chi tiết</h3>
        <p className="mt-2 text-caption text-ink-muted">
          Nội dung đã được RM rà soát, duyệt và gửi doanh nghiệp · Phiên bản {advice.version}
        </p>
        <p className="mt-5 whitespace-pre-line text-body text-ink-soft tabular-nums">
          {advice.advice ? (
            <Figures text={advice.advice} />
          ) : (
            'RM chưa gửi kèm phần diễn giải. Vui lòng liên hệ RM để được giải thích chi tiết.'
          )}
        </p>
      </Card>

      <Notice text={advice.notice} />
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-control bg-ink font-mono text-caption font-medium text-paper">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-1 text-label text-ink-soft">
        <p className="font-medium text-ink">{title}</p>
        {children}
      </div>
    </li>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2.5 px-1 text-xs leading-relaxed text-ink-muted">
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="mt-px h-3.5 w-3.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 7v4M8 4.8v.4" strokeLinecap="round" />
      </svg>
      {text}
    </p>
  );
}

/** Until the RM sends the advice: where the case is in plain words, without internal states or figures. */
function Pending() {
  const steps = [
    ['Ngân hàng nhận hồ sơ', true],
    ['Phân tích dòng tiền và các phương án', false],
    ['RM rà soát và gửi khuyến nghị', false],
  ] as const;
  return (
    <>
      <Card padding="lg">
        <p className="eyebrow flex items-center gap-2 text-butter-ink">
          <span className="dot bg-butter-ink" />
          Đang xử lý
        </p>
        <h2 className="mt-4 text-display-md">Khuyến nghị đang được chuẩn bị</h2>
        <p className="mt-3 text-body text-ink-soft">
          Doanh nghiệp chưa cần làm gì lúc này. Khuyến nghị sẽ hiện ở đây sau khi RM rà soát xong.
        </p>
        <ol className="mt-6 space-y-3 text-sm">
          {steps.map(([label, done]) => (
            <li key={label} className="flex items-center gap-3">
              <span
                className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${done ? 'bg-mint-ink text-white' : 'border border-line-strong text-ink-faint'}`}
              >
                {done ? '✓' : ''}
              </span>
              <span className={done ? 'text-ink' : 'text-ink-muted'}>{label}</span>
            </li>
          ))}
        </ol>
      </Card>
      <Notice text={NOTICE} />
    </>
  );
}
