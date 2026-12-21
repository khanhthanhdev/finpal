import {
  type CaseDetail,
  type DocumentStatus,
  markDocumentMutation,
  recordConsentMutation,
  stateNeedMutation,
  type TaskView,
  withdrawConsentMutation,
} from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { errorText, refreshCase } from '../caseCache';
import {
  DOCUMENT_STATUS_LABELS,
  formatAmount,
  formatDate,
  formatDateTime,
  formatVnd,
  NEED_PURPOSE_LABELS,
  OUTCOME_LABELS,
  TASK_LABELS,
  TASK_STATUS_LABELS,
} from '../format';
import { BADGE_TONES, OUTCOME_TONES, type SemanticTone } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button, buttonClass } from '../ui/Button';
import { Card, cardClass } from '../ui/Card';
import { cx } from '../ui/cx';
import { Input } from '../ui/Input';
import { Figures, Sectioned } from './Figures';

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

export const STEPS = ['Tạo tài khoản', 'Đồng ý dữ liệu', 'Nộp hồ sơ', 'RM xem và duyệt', 'Nhận khuyến nghị'] as const;

/** What the customer reads and does, as the five steps of their journey: consent first; then the conclusion once
 * the RM sent it, or the to-do list with its documents, each in the main column with what to do next beside it. */
export function CustomerView({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const [view, setView] = useState<'advice' | 'todo'>('advice');
  const consent = detail.allowed_events.includes('give_consent');
  const advice = detail.customer_advice;
  const docsDue = detail.tasks.some((t) => t.kind === 'nop_giay_to' && t.status === 'can_lam');
  const step = consent ? 2 : advice ? 5 : docsDue ? 3 : 4;
  const withdraw = detail.allowed_events.includes('withdraw_consent') && <Withdraw smeId={smeId} />;

  let main: ReactNode;
  let aside: ReactNode;
  if (consent) {
    main = <CustomerConsent smeId={smeId} withdrawn={detail.state === 'da_thu_hoi'} />;
    aside = (
      <>
        <SideCard title="Dữ liệu của bạn được xử lý thế nào">
          <ul className="list-disc space-y-2 pl-4 text-label text-ink-soft">
            <li>Mọi con số do bộ máy quy tắc của ngân hàng tính, không phải do trợ lý viết.</li>
            <li>Bạn chỉ thấy khuyến nghị sau khi RM đã duyệt.</li>
            <li>Mỗi lần đồng ý hoặc thu hồi đều được ghi lại kèm thời điểm.</li>
          </ul>
        </SideCard>
        <StatedNeed smeId={smeId} detail={detail} />
        <Notice text={NOTICE} />
      </>
    );
  } else if (advice && view === 'advice') {
    const guide = OUTCOME_GUIDE[advice.outcome];
    main = <Advice detail={detail} />;
    aside = (
      <>
        <SideCard title="Bước tiếp theo">
          {guide && <p className="text-label text-ink-soft">{guide.next}</p>}
          <Button variant="primary" size="lg" onClick={() => setView('todo')} className="mt-4 w-full">
            Xem việc cần làm
          </Button>
        </SideCard>
        <SideCard title="Liên hệ RM khi cần giải thích">
          <p className="text-label text-ink-soft">
            RM phụ trách sẽ giải thích chi tiết và hướng dẫn hồ sơ. Mọi khoản vay vẫn cần ngân hàng thẩm định.
          </p>
        </SideCard>
        <Notice text={advice.notice} />
        {withdraw}
      </>
    );
  } else if (step === 3) {
    main = <Submit smeId={smeId} detail={detail} />;
    aside = (
      <>
        <SideCard title="Tình trạng hồ sơ">
          <Progress detail={detail} />
          <DocumentCounts detail={detail} />
          <p className="mt-3 text-caption text-ink-muted">
            RM thấy ngay mục bạn đánh dấu. Mục chưa có, bạn hẹn ngày nộp và bổ sung sau.
          </p>
        </SideCard>
        <StatedNeed smeId={smeId} detail={detail} />
        <Milestones detail={detail} />
        <History detail={detail} />
        <Notice text={NOTICE} />
        {withdraw}
      </>
    );
  } else {
    const requested = detail.document_counts.can_bo_sung ?? 0;
    main = (
      <>
        {!advice && <Pending />}
        {requested > 0 && (
          <p className={`rounded-tile px-5 py-4 text-label ${BADGE_TONES.warn}`}>
            <span className="font-medium">RM cần thêm {requested} giấy tờ</span> để chuyển hồ sơ sang bước tiếp theo.
            Các mục có nhãn "RM yêu cầu" ở dưới.
          </p>
        )}
        <Todo smeId={smeId} detail={detail} />
      </>
    );
    aside = (
      <>
        <Milestones detail={detail} />
        <History detail={detail} />
        {advice && (
          <Button variant="outline" size="lg" onClick={() => setView('advice')} className="w-full">
            ← Xem khuyến nghị
          </Button>
        )}
        <SideCard title="Khi hồ sơ đủ">
          <p className="text-label text-ink-soft">
            RM sẽ báo bạn. Việc thẩm định do bộ phận riêng của ngân hàng làm, tách khỏi RM, và nằm ngoài phần tư vấn
            này.
          </p>
        </SideCard>
        <Notice text={advice?.notice ?? NOTICE} />
        {withdraw}
      </>
    );
  }

  return (
    <div className="space-y-gutter">
      <Stepper step={step} />
      <div className="grid items-start gap-gutter xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-gutter">{main}</div>
        <aside className="min-w-0 space-y-gutter">{aside}</aside>
      </div>
    </div>
  );
}

/** BR-39: the customer's own estimate of the money they need. For reference only: the bank's figures come from the
 * engine, which never reads it. */
function StatedNeed({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const stated = detail.stated_need;
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('tra_nha_cung_cap');
  const [neededBy, setNeededBy] = useState('');
  const refresh = useRefresh(smeId);
  const save = useMutation({ ...stateNeedMutation(), onSettled: (d) => refresh(d) });
  const canState = detail.allowed_events.includes('state_need');
  if (!stated && !canState) return null;
  const digits = amount.replace(/\D/g, '');
  const submit = () =>
    save.mutate(
      {
        path: { sme_id: smeId },
        body: { amount: Number(digits), purpose, needed_by: neededBy || null },
      },
      { onSuccess: () => setEditing(false) },
    );
  return (
    <SideCard title="Nhu cầu vốn bạn ước tính">
      {stated && !editing ? (
        <>
          <dl className="divide-y divide-line text-label">
            {(
              [
                ['Số tiền', formatVnd(stated.amount)],
                ['Mục đích', NEED_PURPOSE_LABELS[stated.purpose] ?? stated.purpose],
                ['Cần trước ngày', stated.needed_by ? formatDate(stated.needed_by) : 'Chưa nêu'],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="py-2 first:pt-0 last:pb-0">
                <dt className="text-caption text-ink-muted">{k}</dt>
                <dd className="mt-0.5 text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {canState && (
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)} className="mt-3">
              Sửa
            </Button>
          )}
        </>
      ) : (
        <div className="space-y-2.5">
          <Input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Số tiền (đồng)"
            aria-label="Số tiền cần (đồng)"
          />
          <select
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            aria-label="Mục đích"
            className="w-full rounded-control bg-paper px-3.5 py-2 text-label text-ink shadow-tile"
          >
            {Object.entries(NEED_PURPOSE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <Input
            type="date"
            value={neededBy}
            onChange={(e) => setNeededBy(e.target.value)}
            aria-label="Cần trước ngày"
          />
          <Button size="sm" variant="outline" disabled={!digits || save.isPending} onClick={submit}>
            Gửi ước tính
          </Button>
          {save.isError && <p className="text-caption text-rose-ink">{errorText(save.error)}</p>}
        </div>
      )}
      <p className="mt-3 text-caption text-ink-muted">
        Không bắt buộc. RM xem để tham khảo; nhu cầu vốn trong khuyến nghị do bộ máy tính từ dữ liệu dòng tiền.
      </p>
    </SideCard>
  );
}

/** The five steps of the customer's journey, those behind them ticked. */
export function Stepper({ step }: { step: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-label">
      {STEPS.map((label, i) => {
        const n = i + 1;
        return (
          <li key={label} aria-current={n === step ? 'step' : undefined} className="flex items-center gap-2.5">
            {i > 0 && <span aria-hidden="true" className="h-px w-5 bg-line-strong" />}
            <span
              className={cx(
                'grid size-7 shrink-0 place-items-center rounded-full text-caption font-medium',
                n < step && 'bg-mint text-mint-ink',
                n === step && 'bg-ink text-paper',
                n > step && 'border border-line-strong text-ink-faint',
              )}
            >
              {n < step ? '✓' : n}
            </span>
            <span className={n === step ? 'font-medium text-ink' : n < step ? 'text-ink-soft' : 'text-ink-muted'}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function SideCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h3 className="section-title mb-3">{title}</h3>
      {children}
    </Card>
  );
}
const OUTCOME_BARS: Record<string, string> = {
  danger: 'border-l-rose-ink',
  warn: 'border-l-butter-ink',
  neutral: 'border-l-ink',
  ok: 'border-l-ink',
  info: 'border-l-ink',
};

function Advice({ detail }: { detail: CaseDetail }) {
  const advice = detail.customer_advice;
  if (!advice) return null;
  const tone = OUTCOME_TONES[advice.outcome] ?? 'neutral';
  const guide = OUTCOME_GUIDE[advice.outcome];

  return (
    <>
      {/* A white card with the conclusion's colour as a bar on its left edge, as the RM's verdict card has it,
          rather than a filled band. */}
      <Card padding="none" className={`overflow-hidden border-l-4 ${OUTCOME_BARS[tone]}`}>
        <div className="px-tile py-6 sm:px-tile-lg sm:py-8">
          <p className="eyebrow">Kết luận cho doanh nghiệp</p>
          <h2 className="mt-4 text-display-md text-ink sm:text-display-lg">
            {OUTCOME_LABELS[advice.outcome] ?? advice.outcome}
          </h2>
          {guide && <p className="mt-4 max-w-2xl text-body text-ink-soft">{guide.meaning}</p>}
        </div>
        <p className="border-b border-line px-tile py-3 text-label text-ink-soft sm:px-tile-lg">
          <span className="font-medium text-ink">{advice.approved_by}</span> đã duyệt bản này lúc{' '}
          {formatDateTime(advice.approved_at)}.
        </p>
        {advice.product_id && (
          <dl className="grid divide-line sm:grid-cols-3 sm:divide-x">
            {(
              [
                ['Sản phẩm được đề xuất', advice.product_id],
                ['Số tiền gợi ý', advice.amount ? formatVnd(Number(advice.amount.value)) : '—'],
                ['Tiền dùng được từ', advice.funds_date ? formatDate(String(advice.funds_date.value)) : '—'],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="px-tile py-4 sm:px-tile-lg">
                <dt className="text-caption text-ink-muted">{label}</dt>
                <dd className="mt-1 text-title tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="border-t border-line px-tile py-3 text-label text-ink-muted sm:px-tile-lg">
          Mốc cập nhật tiếp theo:{' '}
          <span className="font-medium text-ink">
            {advice.next_update ? formatDate(advice.next_update) : 'chưa xác định'}
          </span>
        </p>
      </Card>

      <Card padding="lg">
        <h3 className="text-display-sm">Diễn giải chi tiết</h3>
        <p className="mt-2 text-caption text-ink-muted">
          Nội dung đã được RM rà soát, duyệt và gửi doanh nghiệp · Phiên bản {advice.version}
        </p>
        <div className="mt-5 tabular-nums">
          {advice.advice ? (
            <Sectioned
              segments={[{ text: advice.advice, evidence_id: null }]}
              // Only the figures the card above names, the suggested amount and the date the money is usable,
              // stand out in the text; every other figure reads as part of its sentence.
              body={(s) => (
                <Figures
                  text={s.map((x) => x.text).join('')}
                  emphasis={[
                    advice.amount ? formatAmount(Number(advice.amount.value)) : '',
                    advice.funds_date ? formatDate(String(advice.funds_date.value)) : '',
                  ]}
                />
              )}
            />
          ) : (
            <p className="text-body text-ink-soft">
              RM chưa gửi kèm phần diễn giải. Vui lòng liên hệ RM để được giải thích chi tiết.
            </p>
          )}
        </div>
      </Card>
    </>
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
    <Card padding="lg">
      <p className="eyebrow flex items-center gap-2 text-butter-ink">
        <span className="dot bg-butter-ink" />
        Đang xử lý
      </p>
      <h2 className="mt-4 text-display-md">Khuyến nghị đang được chuẩn bị</h2>
      <p className="mt-3 text-body text-ink-soft">
        Khuyến nghị sẽ hiện ở đây sau khi RM rà soát xong. Trong lúc chờ, doanh nghiệp có thể chuẩn bị giấy tờ bên dưới.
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
  );
}

function useRefresh(smeId: string) {
  const queryClient = useQueryClient();
  return (data?: CaseDetail) => refreshCase(queryClient, smeId, data);
}

/** SU-02: the customer chooses what the bank may use. The first two are needed for any analysis; the third is
 * recorded only. Withdrawing later stops the case. */
function CustomerConsent({ smeId, withdrawn }: { smeId: string; withdrawn: boolean }) {
  const [cic, setCic] = useState(false);
  const [data, setData] = useState(false);
  const [tax, setTax] = useState(false);
  const refresh = useRefresh(smeId);
  const consent = useMutation({ ...recordConsentMutation(), onSettled: (d) => refresh(d) });
  const option = `${cardClass({ tone: 'oat', padding: 'none' })} flex cursor-pointer items-start gap-3 px-4 py-3.5 text-label text-ink has-checked:bg-paper has-checked:shadow-tile`;
  const items = [
    [
      cic,
      setCic,
      'Tra cứu thông tin tín dụng CIC',
      'Để RM biết các khoản vay hiện có và nghĩa vụ trả nợ sắp đến hạn.',
      'Bắt buộc',
    ],
    [
      data,
      setData,
      'Dùng dữ liệu tài khoản, công nợ và hóa đơn',
      'Để dự báo thời điểm thiếu tiền và chọn thời điểm vay.',
      'Bắt buộc',
    ],
    [
      tax,
      setTax,
      'Dùng tờ khai thuế và hóa đơn điện tử',
      'Giúp đối chiếu nguồn trả nợ. Có thể bổ sung sau.',
      'Tùy chọn',
    ],
  ] as const;
  return (
    <Card padding="lg">
      <p className="eyebrow">{withdrawn ? 'Đã thu hồi đồng ý' : 'Bước 2 · Đồng ý dữ liệu'}</p>
      <h2 className="mt-3 text-display-sm">
        {withdrawn ? 'Đồng ý lại để tiếp tục nhận tư vấn' : 'Chọn dữ liệu ngân hàng được dùng'}
      </h2>
      <p className="mt-2 text-label text-ink-muted">
        Ngân hàng dùng các dữ liệu dưới đây để xem vì sao doanh nghiệp thiếu tiền và cách vay rẻ nhất. Bạn chọn từng
        mục.
      </p>
      <div className="mt-6 space-y-2.5">
        {items.map(([checked, set, label, hint, need]) => (
          <label key={label} className={option}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => set(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-ink"
            />
            <span className="flex-1">
              <span className="block font-medium">{label}</span>
              <span className="mt-0.5 block text-caption text-ink-muted">{hint}</span>
            </span>
            <Badge size="sm">{need}</Badge>
          </label>
        ))}
      </div>
      <p className={`mt-5 rounded-control px-3.5 py-2.5 text-label ${BADGE_TONES.warn}`}>
        Đồng ý này chỉ để tư vấn. Đây không phải hồ sơ xin vay và không đồng nghĩa ngân hàng sẽ cho vay.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          size="lg"
          disabled={!cic || !data || consent.isPending}
          onClick={() =>
            consent.mutate({ path: { sme_id: smeId }, body: { cic, customer_data: data, tax_invoice: tax } })
          }
        >
          {consent.isPending ? 'Đang phân tích…' : 'Đồng ý và tiếp tục'}
        </Button>
        <Link to="/welcome" className={buttonClass({ variant: 'outline', size: 'lg' })}>
          Để sau
        </Link>
      </div>
      <p className="mt-3 text-caption text-ink-muted">Bạn thu hồi đồng ý được bất cứ lúc nào, ngay trên trang này.</p>
      {consent.isError && <p className="mt-3 text-label text-rose-ink">{errorText(consent.error)}</p>}
    </Card>
  );
}

const STATUS_TONES: Record<string, SemanticTone> = { can_lam: 'warn', da_hen: 'info', cho: 'neutral', xong: 'ok' };

/** SU-06, SU-10, SU-11: what waits on the customer and on the bank, with progress; each document is marked
 * "đã có" or promised for a date, and every submission stays in its history. */
function Todo({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const { tasks, progress, documents } = detail;
  const canMark = detail.allowed_events.includes('mark_document');
  const docs = Object.fromEntries(documents.map((d) => [d.code, d]));
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <Card padding="lg">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-display-sm">Việc cần làm</h3>
        <span className="text-label text-ink-muted tabular-nums">
          Xong {progress.done}/{progress.total}
        </span>
      </div>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-sand"
        role="progressbar"
        aria-valuenow={progress.done}
        aria-valuemin={0}
        aria-valuemax={progress.total}
      >
        <div className="h-full rounded-full bg-mint-ink" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {tasks.map((t) => (
          <TodoRow
            key={`${t.kind}-${t.item ?? ''}`}
            smeId={smeId}
            task={t}
            doc={t.item ? docs[t.item] : undefined}
            canMark={canMark}
          />
        ))}
      </ul>
      <p className="mt-3 text-caption text-ink-muted">
        Chưa nhận tệp tải lên: doanh nghiệp đánh dấu giấy tờ đã có hoặc hẹn ngày nộp, RM nhận bản giấy hoặc qua kênh đã
        thống nhất rồi xác minh.
      </p>
    </Card>
  );
}

function TodoRow({
  smeId,
  task,
  doc,
  canMark,
}: {
  smeId: string;
  task: TaskView;
  doc?: DocumentStatus;
  canMark: boolean;
}) {
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const refresh = useRefresh(smeId);
  const mark = useMutation({ ...markDocumentMutation(), onSettled: (d) => refresh(d) });
  const send = (status: 'da_co' | 'hen_nop') =>
    mark.mutate(
      {
        path: { sme_id: smeId, code: task.item ?? '' },
        body: { status, due: status === 'hen_nop' ? due : null, note },
      },
      {
        onSuccess: () => {
          setDue('');
          setNote('');
        },
      },
    );
  // The RM's latest word on this document, such as why it was found wanting.
  const rmNote = [...(doc?.history ?? [])].reverse().find((h) => h.role === 'rm' && h.note)?.note;
  const open = canMark && task.kind === 'nop_giay_to' && (task.status === 'can_lam' || task.status === 'da_hen');
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1 text-label text-ink">
          {task.item_name ?? TASK_LABELS[task.kind] ?? task.kind}
        </span>
        {doc?.status === 'can_bo_sung' && <Badge tone="danger">RM yêu cầu</Badge>}
        <Badge tone={STATUS_TONES[task.status] ?? 'neutral'} dot>
          {TASK_STATUS_LABELS[task.status] ?? task.status}
          {task.due && ` · ${formatDate(task.due)}`}
        </Badge>
      </div>
      {rmNote && <p className="text-caption text-ink-muted">RM: {rmNote}</p>}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú cho RM"
            className="min-w-0 flex-1"
          />
          <Button size="sm" variant="outline" disabled={mark.isPending} onClick={() => send('da_co')}>
            Báo RM đã có
          </Button>
          {/* The field fills its box, so the box sets its width. */}
          <span className="w-40 shrink-0">
            <Input
              size="sm"
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              aria-label="Ngày hẹn nộp"
            />
          </span>
          <Button size="sm" variant="ghost" disabled={mark.isPending || !due} onClick={() => send('hen_nop')}>
            Hẹn nộp
          </Button>
        </div>
      )}
      {mark.isError && <p className="text-caption text-rose-ink">{errorText(mark.error)}</p>}
    </li>
  );
}

/** SU-10: step 3, the first submission: one card per document the customer has to mark. */
function Submit({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const canMark = detail.allowed_events.includes('mark_document');
  const docs = Object.fromEntries(detail.documents.map((d) => [d.code, d]));
  const tasks = detail.tasks.filter((t) => t.kind === 'nop_giay_to');
  return (
    <>
      <div>
        <h2 className="text-display-md">Nộp hồ sơ ban đầu</h2>
        <p className="mt-2 text-label text-ink-muted">
          Với từng giấy tờ, báo RM là bạn đã có, hoặc hẹn ngày nộp. Chưa nhận tệp tải lên: RM nhận bản giấy hoặc qua
          kênh đã thống nhất rồi xác minh.
        </p>
      </div>
      {tasks.map((t) => (
        <Card key={t.item ?? t.kind} padding="none" className="px-tile">
          <ul>
            <TodoRow smeId={smeId} task={t} doc={t.item ? docs[t.item] : undefined} canMark={canMark} />
          </ul>
        </Card>
      ))}
    </>
  );
}

/** Done of total, as the API counts them. */
function Progress({ detail }: { detail: CaseDetail }) {
  const { done, total } = detail.progress;
  return (
    <div>
      <p className="text-label text-ink-soft tabular-nums">
        Xong {done}/{total} việc
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-sand"
        role="progressbar"
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={total}
      >
        <div className="h-full rounded-full bg-mint-ink" style={{ width: total ? `${(done / total) * 100}%` : 0 }} />
      </div>
    </div>
  );
}

/** The documents by status, as the API counts them. */
function DocumentCounts({ detail }: { detail: CaseDetail }) {
  const counts = Object.entries(detail.document_counts);
  if (counts.length === 0) return null;
  return (
    <dl className="mt-4 space-y-1.5 text-label">
      {counts.map(([status, n]) => (
        <div key={status} className="flex justify-between gap-3">
          <dt className="text-ink-soft">{DOCUMENT_STATUS_LABELS[status] ?? status}</dt>
          <dd className="font-medium text-ink tabular-nums">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

const MILESTONE_LABELS: Record<string, string> = {
  dong_y: 'Đã đồng ý cho ngân hàng dùng dữ liệu',
  da_duyet: 'RM đã duyệt khuyến nghị',
  da_gui: 'RM đã gửi khuyến nghị',
  ban_giao: 'Đã chuyển sang thẩm định',
};

/** SU-06: the steps the case has taken, with dates, and none of who took them. */
function Milestones({ detail }: { detail: CaseDetail }) {
  if (detail.milestones.length === 0) return null;
  return (
    <SideCard title="Tiến độ">
      <ol className="space-y-2.5">
        {detail.milestones.map((m) => (
          <li key={m.kind} className="flex items-start gap-2.5 text-label">
            <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-mint-ink text-[10px] text-white">
              ✓
            </span>
            <span>
              <span className="block text-ink">{MILESTONE_LABELS[m.kind] ?? m.kind}</span>
              <span className="text-caption text-ink-muted">{formatDateTime(m.at)}</span>
            </span>
          </li>
        ))}
      </ol>
    </SideCard>
  );
}

/** SU-11: every submission and RM answer on any document, newest first; nothing is overwritten. */
function History({ detail }: { detail: CaseDetail }) {
  const entries = detail.documents
    .flatMap((d) => d.history.map((h) => ({ ...h, name: d.name })))
    .sort((a, b) => b.seq - a.seq);
  if (entries.length === 0) return null;
  return (
    <SideCard title="Lịch sử gửi">
      <ol className="divide-y divide-line">
        {entries.map((h) => (
          <li key={`${h.seq}-${h.name}`} className="py-2 first:pt-0 last:pb-0">
            <p className="text-label font-medium text-ink">{h.name}</p>
            <p className="text-caption text-ink-muted">
              {formatDateTime(h.at)} ·{' '}
              {h.role === 'rm'
                ? h.result === 'dat'
                  ? 'RM xác minh đạt'
                  : h.result === 'khong_dat'
                    ? 'RM xác minh chưa đạt'
                    : 'RM yêu cầu bổ sung'
                : h.status === 'hen_nop'
                  ? `Hẹn nộp ${h.due ? formatDate(h.due) : ''}`
                  : 'Báo đã có'}
            </p>
          </li>
        ))}
      </ol>
    </SideCard>
  );
}

/** DQ-10: withdrawing stops the case; the customer no longer sees the advice and the log stays. */
function Withdraw({ smeId }: { smeId: string }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const refresh = useRefresh(smeId);
  const withdraw = useMutation({ ...withdrawConsentMutation(), onSettled: (d) => refresh(d) });
  return (
    <div className="px-1 text-caption text-ink-muted">
      {asking ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>Thu hồi đồng ý sẽ dừng hồ sơ và ẩn khuyến nghị. Lý do (tùy chọn):</span>
          <Input size="sm" value={reason} onChange={(e) => setReason(e.target.value)} className="min-w-0 flex-1" />
          <Button
            size="sm"
            variant="primary"
            disabled={withdraw.isPending}
            onClick={() => withdraw.mutate({ path: { sme_id: smeId }, body: { reason } })}
          >
            Xác nhận thu hồi
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            Giữ đồng ý
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="underline decoration-dotted underline-offset-4 hover:text-ink"
        >
          Thu hồi đồng ý dùng dữ liệu
        </button>
      )}
      {withdraw.isError && <p className="mt-2 text-rose-ink">{errorText(withdraw.error)}</p>}
    </div>
  );
}
