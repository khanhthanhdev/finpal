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
  CUSTOMER_DOCUMENT_STATUS_LABELS,
  CUSTOMER_STATE_LABELS,
  formatDate,
  formatDateTime,
  formatVnd,
  NEED_PURPOSE_LABELS,
  OUTCOME_LABELS,
  TASK_LABELS,
  TASK_STATUS_LABELS,
} from '../format';
import { LANG, tr } from '../lang';
import { localize, terms } from '../terms';
import { BADGE_TONES, OUTCOME_TONES, type SemanticTone } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button, buttonClass } from '../ui/Button';
import { Card, cardClass } from '../ui/Card';
import { cx } from '../ui/cx';
import { DateInput, Input } from '../ui/Input';
import { Figures, Sectioned } from './Figures';

// Shown until the API returns the advice the RM sent, which carries the same notice.
const NOTICE = terms.loi_nhac_phap_ly;

// What each engine outcome means for the customer, and the next step it asks of them. Plain words only:
// every figure stays in the RM-approved text below, which the engine filled in.
const OUTCOME_GUIDE: Record<string, { meaning: string; next: string }> = terms.ket_luan_cho_khach_hang;

export const STEPS = terms.cac_buoc_cua_khach_hang;

/** What the customer reads and does, as the five steps of their journey: consent first; then the conclusion once
 * the RM sent it, or the to-do list with its documents, each in the main column with what to do next beside it. */
export function CustomerView({ smeId, detail }: { smeId: string; detail: CaseDetail }) {
  const [view, setView] = useState<'advice' | 'todo'>('advice');
  const consent = detail.allowed_events.includes('give_consent');
  const advice = detail.customer_advice;
  const docs = detail.tasks.filter((t) => t.kind === 'nop_giay_to');
  // The RM's approval moves the customer on even with documents missing; before it, documents they have not
  // answered for hold them at step 3. A promised document lets them on, but still counts as missing.
  const docsDue = docs.some((t) => t.status === 'can_lam');
  const docsLeft = docs.filter((t) => t.status === 'can_lam' || t.status === 'da_hen').length;
  const step = consent ? 2 : advice ? 5 : docsDue && detail.state !== 'da_duyet' ? 3 : 4;
  const withdraw = detail.allowed_events.includes('withdraw_consent') && <Withdraw smeId={smeId} />;

  let main: ReactNode;
  let aside: ReactNode;
  if (consent) {
    main = <CustomerConsent smeId={smeId} withdrawn={detail.state === 'da_thu_hoi'} />;
    aside = (
      <>
        <SideCard title={tr('Dữ liệu được sử dụng như thế nào', 'How your data is used')}>
          <ul className="list-disc space-y-2 pl-4 text-label text-ink-soft">
            <li>
              {tr(
                'Số liệu trong bản tư vấn được tính từ dữ liệu bạn cho phép, theo quy tắc của ngân hàng.',
                "Figures in the advice are calculated from the data you allow, following the bank's rules.",
              )}
            </li>
            <li>
              {tr(
                'Bạn có thể xem bản tư vấn sau khi chuyên viên duyệt và gửi.',
                'You can read the advice after your relationship manager approves and sends it.',
              )}
            </li>
            <li>
              {tr(
                'Mỗi lần cho phép hoặc rút chấp thuận đều được ghi lại kèm thời điểm.',
                'Every time you give or withdraw consent, it is recorded with the time.',
              )}
            </li>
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
        <SideCard title={tr('Việc cần làm tiếp theo', 'What to do next')}>
          {guide && <p className="text-label text-ink-soft">{guide.next}</p>}
          <Button variant="primary" size="lg" onClick={() => setView('todo')} className="mt-4 w-full">
            {tr('Xem việc cần làm', 'View your to-do list')}
          </Button>
        </SideCard>
        <SideCard title={tr('Liên hệ chuyên viên phụ trách', 'Contact your relationship manager')}>
          <p className="text-label text-ink-soft">
            {tr(
              'Chuyên viên giải thích bản tư vấn và hướng dẫn bạn chuẩn bị giấy tờ.',
              'Your relationship manager can explain the advice and help you prepare your documents.',
            )}
          </p>
        </SideCard>
        <Notice text={localize(advice.notice)} />
        {withdraw}
      </>
    );
  } else if (step === 3) {
    main = <Submit smeId={smeId} detail={detail} />;
    aside = (
      <>
        <SideCard title={tr('Tiến độ giấy tờ', 'Document progress')}>
          <Progress detail={detail} />
          <DocumentCounts detail={detail} />
          <p className="mt-3 text-caption text-ink-muted">
            {tr(
              'Chuyên viên thấy cập nhật của bạn ngay. Nếu chưa có giấy tờ, bạn có thể chọn ngày dự kiến nộp.',
              "Your relationship manager sees your updates right away. If you don't have a document yet, you can choose the date you plan to submit it.",
            )}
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
        {!advice && <Pending state={detail.state} />}
        {requested > 0 && (
          <p className={`rounded-tile px-5 py-4 text-label ${BADGE_TONES.warn}`}>
            {tr(
              <>
                <span className="font-medium">Chuyên viên yêu cầu bổ sung {requested} giấy tờ</span> để tiếp tục xử lý
                hồ sơ. Xem các mục có nhãn “{REQUESTED}” bên dưới.
              </>,
              <>
                <span className="font-medium">
                  Your relationship manager asked for more on {requested} {requested === 1 ? 'document' : 'documents'}
                </span>{' '}
                to continue with your case. See the items labelled “{REQUESTED}” below.
              </>,
            )}
          </p>
        )}
        <Todo smeId={smeId} detail={detail} />
      </>
    );
    aside = (
      <>
        {/* Approved with documents still due: the customer can state their need until the advice is sent. */}
        {docsDue && !advice && <StatedNeed smeId={smeId} detail={detail} />}
        <Milestones detail={detail} />
        <History detail={detail} />
        {advice && (
          <Button variant="outline" size="lg" onClick={() => setView('advice')} className="w-full">
            {tr('← Xem bản tư vấn', '← View the advice')}
          </Button>
        )}
        <SideCard title={tr('Khi hồ sơ đủ giấy tờ', 'When all documents are in')}>
          <p className="text-label text-ink-soft">
            {tr(
              'Chuyên viên sẽ thông báo bước tiếp theo. Nếu hồ sơ được chuyển thẩm định, một bộ phận khác của ngân hàng sẽ xem xét.',
              'Your relationship manager will tell you the next step. If your case is sent for appraisal, another team at the bank will review it.',
            )}
          </p>
        </SideCard>
        <Notice text={advice ? localize(advice.notice) : NOTICE} />
        {withdraw}
      </>
    );
  }

  return (
    <div className="space-y-gutter">
      <Stepper step={step} docsLeft={docsLeft} />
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
  const [neededBy, setNeededBy] = useState<string | null>('');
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
    <SideCard title={tr('Nhu cầu vốn bạn ước tính', 'Your own funding estimate')}>
      {stated && !editing ? (
        <>
          <dl className="divide-y divide-line text-label">
            {(
              [
                [tr('Số tiền', 'Amount'), formatVnd(stated.amount)],
                [
                  tr('Mục đích sử dụng vốn', 'What the funds are for'),
                  NEED_PURPOSE_LABELS[stated.purpose] ?? stated.purpose,
                ],
                [
                  tr('Ngày cần có vốn', 'Date you need the funds'),
                  stated.needed_by ? formatDate(stated.needed_by) : tr('Chưa xác định', 'Not yet known'),
                ],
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
              {tr('Chỉnh sửa', 'Edit')}
            </Button>
          )}
        </>
      ) : (
        <div className="space-y-2.5">
          <Input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={tr('Số tiền (đồng)', 'Amount (VND)')}
            aria-label={tr('Số tiền (đồng)', 'Amount (VND)')}
          />
          <select
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            aria-label={tr('Mục đích sử dụng vốn', 'What the funds are for')}
            className="w-full rounded-control bg-paper px-3.5 py-2 text-label text-ink shadow-tile"
          >
            {Object.entries(NEED_PURPOSE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <DateInput
            value={neededBy}
            onChange={setNeededBy}
            aria-label={tr('Ngày cần có vốn', 'Date you need the funds')}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!digits || neededBy === null || save.isPending}
            onClick={submit}
          >
            {tr('Gửi nhu cầu dự kiến', 'Send estimate')}
          </Button>
          {save.isError && <p className="text-caption text-rose-ink">{localize(errorText(save.error))}</p>}
        </div>
      )}
      <p className="mt-3 text-caption text-ink-muted">
        {tr(
          'Thông tin này là tùy chọn. Chuyên viên dùng để tham khảo khi rà soát hồ sơ.',
          'This is optional. Your relationship manager uses it for reference when reviewing your case.',
        )}
      </p>
    </SideCard>
  );
}

/** The five steps of the customer's journey, those behind them ticked; the documents step gets its tick only once
 * none is missing, and says how many are until then. */
export function Stepper({ step, docsLeft = 0 }: { step: number; docsLeft?: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-label">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const missing = n === 3 && n < step && docsLeft > 0;
        return (
          <li key={label} aria-current={n === step ? 'step' : undefined} className="flex items-center gap-2.5">
            {i > 0 && <span aria-hidden="true" className="h-px w-5 bg-line-strong" />}
            <span
              className={cx(
                'grid size-7 shrink-0 place-items-center rounded-full text-caption font-medium',
                n < step && (missing ? BADGE_TONES.warn : 'bg-mint text-mint-ink'),
                n === step && 'bg-ink text-paper',
                n > step && 'border border-line-strong text-ink-faint',
              )}
            >
              {n < step && !missing ? '✓' : n}
            </span>
            <span className={n === step ? 'font-medium text-ink' : n < step ? 'text-ink-soft' : 'text-ink-muted'}>
              {label}
              {missing && (
                <span className="text-butter-ink">
                  {' '}
                  · {tr(`Còn ${docsLeft} giấy tờ`, `${docsLeft} ${docsLeft === 1 ? 'document' : 'documents'} left`)}
                </span>
              )}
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
function Advice({ detail }: { detail: CaseDetail }) {
  const advice = detail.customer_advice;
  if (!advice) return null;
  const tone = OUTCOME_TONES[advice.outcome] ?? 'neutral';
  const guide = OUTCOME_GUIDE[advice.outcome];

  return (
    <>
      {/* A plain white card, as the RM's verdict card is; only a conclusion against lending turns the title rose. */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-tile py-6 sm:px-tile-lg sm:py-8">
          <p className="eyebrow">{tr('Kết luận dành cho doanh nghiệp', 'Conclusion for your business')}</p>
          <h2 className={`mt-4 text-display-md sm:text-display-lg ${tone === 'danger' ? 'text-rose-ink' : 'text-ink'}`}>
            {OUTCOME_LABELS[advice.outcome] ?? advice.outcome}
          </h2>
          {guide && <p className="mt-4 max-w-2xl text-body text-ink-soft">{guide.meaning}</p>}
        </div>
        <p className="border-b border-line px-tile py-3 text-label text-ink-soft sm:px-tile-lg">
          {tr(
            <>
              <span className="font-medium text-ink">{advice.approved_by}</span> đã duyệt bản tư vấn này lúc{' '}
              {formatDateTime(advice.approved_at)}.
            </>,
            <>
              <span className="font-medium text-ink">{localize(advice.approved_by)}</span> approved this advice on{' '}
              {formatDateTime(advice.approved_at)}.
            </>,
          )}
        </p>
        {advice.product_id && (
          <dl className="grid divide-line sm:grid-cols-3 sm:divide-x">
            {(
              [
                [
                  tr('Phương án vốn đề xuất', 'Proposed funding option'),
                  `${localize(advice.product_name ?? '')} · ${advice.provider}`,
                ],
                [
                  tr('Số tiền đề xuất', 'Proposed amount'),
                  advice.amount ? formatVnd(Number(advice.amount.value)) : tr('Chưa xác định', 'Not yet known'),
                ],
                [
                  tr('Ngày dự kiến có vốn', 'Expected funding date'),
                  advice.funds_date
                    ? formatDate(String(advice.funds_date.value))
                    : tr('Chưa xác định', 'Not yet known'),
                ],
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
          {detail.funds_date_passed && (
            <span className="block text-ink">
              {tr(
                <>
                  Ngày dự kiến có vốn được ước tính theo dữ liệu đến ngày {formatDate(advice.data_date)} và đã qua. Liên
                  hệ chuyên viên phụ trách để biết ngày mới.
                </>,
                <>
                  The expected funding date was estimated from data up to {formatDate(advice.data_date)} and has passed.
                  Contact your relationship manager for a new date.
                </>,
              )}
            </span>
          )}
          {advice.next_update ? (
            <>
              {tr('Ngày cập nhật tiếp theo:', 'Next update:')}{' '}
              <span className="font-medium text-ink tabular-nums">{formatDate(advice.next_update)}</span>
            </>
          ) : (
            tr('Chưa có ngày cập nhật tiếp theo', 'No next update date yet')
          )}
        </p>
      </Card>

      <Card padding="lg">
        <h3 className="text-display-sm">{tr('Chi tiết bản tư vấn', 'Advice details')}</h3>
        <p className="mt-2 text-caption text-ink-muted">
          {tr(
            `Chuyên viên đã rà soát, duyệt và gửi nội dung này · Bản ${advice.version}`,
            `Your relationship manager reviewed, approved and sent this · Version ${advice.version}`,
          )}
        </p>
        {advice.advice && advice.lang !== LANG && (
          <p className="mt-1 text-caption text-ink-muted">
            {tr('Nội dung dưới đây viết bằng tiếng Anh.', 'The advice below is written in Vietnamese.')}
          </p>
        )}
        <div className="mt-5 tabular-nums" lang={advice.advice ? advice.lang : undefined}>
          {advice.advice ? (
            <Sectioned
              segments={[{ text: advice.advice, evidence_id: null }]}
              // Only the figures the card above names, the suggested amount and the date the money is usable,
              // stand out in the text; every other figure reads as part of its sentence.
              body={(s) => (
                <Figures
                  text={s.map((x) => x.text).join('')}
                  emphasis={[
                    // Written as the advice's own language writes it, to be found in its text.
                    advice.amount
                      ? Number(advice.amount.value).toLocaleString(advice.lang === 'en' ? 'en-GB' : 'vi-VN')
                      : '',
                    advice.funds_date ? formatDate(String(advice.funds_date.value)) : '',
                  ]}
                />
              )}
            />
          ) : (
            <p className="text-body text-ink-soft">
              {tr(
                'Bản tư vấn này chưa có phần giải thích. Liên hệ chuyên viên phụ trách để được giải thích chi tiết.',
                'This advice has no written explanation yet. Contact your relationship manager for a detailed explanation.',
              )}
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

/** Until the RM sends the advice: where the case is in the customer's words, without figures. */
function Pending({ state }: { state: string }) {
  const steps = [
    [tr('Ngân hàng đã nhận hồ sơ', 'The bank has received your case'), true],
    // The engine runs right after consent, so any later state has its results.
    [tr('Phân tích dòng tiền và phương án vốn', 'Analysing cash flow and funding options'), state !== 'da_dong_y'],
    [tr('Chuyên viên rà soát và gửi bản tư vấn', 'Your relationship manager reviews and sends the advice'), false],
  ] as const;
  return (
    <Card padding="lg">
      <p className="eyebrow flex items-center gap-2 text-butter-ink">
        <span className="dot bg-butter-ink" />
        {state === 'da_dong' ? tr('Đã kết thúc', 'Ended') : tr('Đang xử lý', 'In progress')}
      </p>
      <h2 className="mt-4 text-display-md">{CUSTOMER_STATE_LABELS[state] ?? CUSTOMER_STATE_LABELS.da_tinh}</h2>
      <p className="mt-3 text-body text-ink-soft">
        {state === 'da_dong'
          ? tr(
              'Liên hệ chuyên viên phụ trách nếu doanh nghiệp cần tư vấn thêm.',
              'Contact your relationship manager if your business needs more advice.',
            )
          : state === 'da_duyet'
            ? tr(
                'Chuyên viên đã duyệt nội dung. Bạn có thể xem bản tư vấn tại đây sau khi chuyên viên gửi.',
                'Your relationship manager has approved the advice. You can read it here once it is sent.',
              )
            : tr(
                'Bạn có thể xem bản tư vấn tại đây sau khi chuyên viên duyệt và gửi. Trong lúc chờ, bạn có thể chuẩn bị giấy tờ bên dưới.',
                'You can read the advice here after your relationship manager approves and sends it. Meanwhile, you can prepare the documents below.',
              )}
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
      tr('Tra cứu thông tin tín dụng tại CIC', 'Check your credit information at CIC'),
      tr(
        'Để xem các khoản vay hiện có và nghĩa vụ trả nợ sắp đến hạn.',
        'To see your current loans and repayments coming due.',
      ),
      tr('Bắt buộc', 'Required'),
    ],
    [
      data,
      setData,
      tr('Sử dụng dữ liệu tài khoản, công nợ và hóa đơn', 'Use account, receivables, payables and invoice data'),
      tr('Để dự báo dòng tiền và so sánh phương án vốn.', 'To forecast cash flow and compare funding options.'),
      tr('Bắt buộc', 'Required'),
    ],
    [
      tax,
      setTax,
      tr('Tờ khai thuế và hóa đơn điện tử', 'Tax returns and e-invoices'),
      tr('Bạn vẫn nhận được tư vấn nếu không chọn mục này.', 'You still get advice if you leave this unticked.'),
      tr('Tùy chọn', 'Optional'),
    ],
  ] as const;
  return (
    <Card padding="lg">
      <p className="eyebrow">
        {withdrawn
          ? CUSTOMER_STATE_LABELS.da_thu_hoi
          : tr('Bước 2 · Chấp thuận sử dụng dữ liệu', 'Step 2 · Data consent')}
      </p>
      <h2 className="mt-3 text-display-sm">
        {withdrawn
          ? tr('Cho phép sử dụng dữ liệu để tiếp tục tư vấn', 'Allow data use to continue your advice')
          : tr('Cho phép sử dụng dữ liệu để tư vấn', 'Allow data use for your advice')}
      </h2>
      <p className="mt-2 text-label text-ink-muted">
        {tr(
          'Chọn dữ liệu được phép sử dụng để phân tích dòng tiền và tư vấn phương án vốn.',
          'Choose the data that may be used to analyse your cash flow and advise on funding options.',
        )}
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
        {tr(
          'Chấp thuận này chỉ dùng cho việc tư vấn, không phải đăng ký vay. Ngân hàng quyết định việc cho vay sau khi thẩm định hồ sơ.',
          'This consent is for advice only and is not a loan application. The bank decides on lending after appraising your case.',
        )}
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
          {consent.isPending
            ? tr('Đang phân tích dòng tiền…', 'Analysing your cash flow…')
            : tr('Đồng ý và tiếp tục', 'Agree and continue')}
        </Button>
        <Link to="/welcome" className={buttonClass({ variant: 'outline', size: 'lg' })}>
          {tr('Để sau', 'Not now')}
        </Link>
      </div>
      <p className="mt-3 text-caption text-ink-muted">
        {(!cic || !data) && tr('Chọn hai mục bắt buộc để tiếp tục. ', 'Tick the two required items to continue. ')}
        {tr(
          'Bạn có thể rút chấp thuận sử dụng dữ liệu tại trang này.',
          'You can withdraw your data consent on this page.',
        )}
      </p>
      {consent.isError && <p className="mt-3 text-label text-rose-ink">{localize(errorText(consent.error))}</p>}
    </Card>
  );
}

const STATUS_TONES: Record<string, SemanticTone> = { can_lam: 'warn', da_hen: 'info', cho: 'neutral', xong: 'ok' };

const HOW_TO_SUBMIT = tr(
  'Báo giấy tờ bạn đã có hoặc chọn ngày dự kiến nộp. Gửi giấy tờ cho chuyên viên qua kênh đã thống nhất.',
  'Report the documents you already have, or choose the date you plan to submit them. Send documents to your relationship manager through the agreed channel.',
);

// The mark on a document the RM asked for again, beside its status.
const REQUESTED = tr('Chuyên viên yêu cầu', 'Requested');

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
        <h3 className="text-display-sm">{tr('Việc cần làm', 'To-do list')}</h3>
        <span className="text-label text-ink-muted tabular-nums">
          {tr(`Đã xong ${progress.done}/${progress.total}`, `${progress.done}/${progress.total} done`)}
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
      <p className="mt-3 text-caption text-ink-muted">{HOW_TO_SUBMIT}</p>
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
  const [due, setDue] = useState<string | null>('');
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
          {task.item_name ? localize(task.item_name) : (TASK_LABELS[task.kind] ?? task.kind)}
        </span>
        {doc?.status === 'can_bo_sung' && <Badge tone="danger">{REQUESTED}</Badge>}
        <Badge tone={STATUS_TONES[task.status] ?? 'neutral'} dot>
          {(doc && doc.status !== 'can_bo_sung' && CUSTOMER_DOCUMENT_STATUS_LABELS[doc.status]) ||
            (TASK_STATUS_LABELS[task.status] ?? task.status)}
          {task.due && tr(` ngày ${formatDate(task.due)}`, ` for ${formatDate(task.due)}`)}
        </Badge>
      </div>
      {rmNote && (
        <p className="text-caption text-ink-muted">
          {tr('Chuyên viên ghi chú:', "Relationship manager's note:")} {rmNote}
        </p>
      )}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            size="sm"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Ghi chú cho chuyên viên (tùy chọn)', 'Note to your relationship manager (optional)')}
            aria-label={tr('Ghi chú cho chuyên viên (tùy chọn)', 'Note to your relationship manager (optional)')}
            className="min-w-0 flex-1"
          />
          <Button size="sm" variant="outline" disabled={mark.isPending} onClick={() => send('da_co')}>
            {tr('Báo đã có giấy tờ', 'I have this document')}
          </Button>
          {/* The field fills its box, so the box sets its width. */}
          <span className="w-40 shrink-0">
            <DateInput
              size="sm"
              value={due}
              onChange={setDue}
              title={tr('Ngày dự kiến nộp', 'Planned submission date')}
              aria-label={tr('Ngày dự kiến nộp', 'Planned submission date')}
            />
          </span>
          <Button size="sm" variant="ghost" disabled={mark.isPending || !due} onClick={() => send('hen_nop')}>
            {tr('Lưu ngày hẹn', 'Save date')}
          </Button>
        </div>
      )}
      {mark.isError && <p className="text-caption text-rose-ink">{localize(errorText(mark.error))}</p>}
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
        <h2 className="text-display-md">{tr('Chuẩn bị giấy tờ hồ sơ', 'Prepare your documents')}</h2>
        <p className="mt-2 text-label text-ink-muted">{HOW_TO_SUBMIT}</p>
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
        {tr(`Đã xong ${done}/${total} việc`, `${done}/${total} ${total === 1 ? 'task' : 'tasks'} done`)}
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
          <dt className="text-ink-soft">{CUSTOMER_DOCUMENT_STATUS_LABELS[status] ?? status}</dt>
          <dd className="font-medium text-ink tabular-nums">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

const MILESTONE_LABELS: Record<string, string> = {
  dong_y: tr('Đã cho phép sử dụng dữ liệu', 'Data consent given'),
  da_duyet: tr('Chuyên viên đã duyệt bản tư vấn', 'Relationship manager approved the advice'),
  da_gui: tr('Chuyên viên đã gửi bản tư vấn', 'Relationship manager sent the advice'),
  ban_giao: tr('Đã chuyển hồ sơ để thẩm định', 'Case sent for appraisal'),
};

/** SU-06: the steps the case has taken, with dates, and none of who took them. */
function Milestones({ detail }: { detail: CaseDetail }) {
  if (detail.milestones.length === 0) return null;
  return (
    <SideCard title={tr('Tiến độ hồ sơ', 'Case progress')}>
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

const HISTORY_LABELS: Record<string, string> = terms.lich_su_giay_to_cho_khach_hang;

/** SU-11: every submission and RM answer on any document, newest first; nothing is overwritten. */
function History({ detail }: { detail: CaseDetail }) {
  const entries = detail.documents
    .flatMap((d) => d.history.map((h) => ({ ...h, name: d.name })))
    .sort((a, b) => b.seq - a.seq);
  if (entries.length === 0) return null;
  return (
    <SideCard title={tr('Lịch sử cập nhật giấy tờ', 'Document update history')}>
      <ol className="divide-y divide-line">
        {entries.map((h) => (
          <li key={`${h.seq}-${h.name}`} className="py-2 first:pt-0 last:pb-0">
            <p className="text-label font-medium text-ink">{localize(h.name)}</p>
            <p className="text-caption text-ink-muted">
              {formatDateTime(h.at)} · {HISTORY_LABELS[h.status ?? h.result ?? h.event] ?? h.event}
              {h.due && ` ${formatDate(h.due)}`}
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
          <span>
            {tr(
              'Hồ sơ tư vấn sẽ dừng và bản tư vấn sẽ được ẩn. Lý do rút chấp thuận (tùy chọn):',
              'Your advisory case will stop and the advice will be hidden. Reason for withdrawing consent (optional):',
            )}
          </span>
          <Input
            size="sm"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label={tr('Lý do rút chấp thuận (tùy chọn)', 'Reason for withdrawing consent (optional)')}
            className="min-w-0 flex-1"
          />
          <Button
            size="sm"
            variant="primary"
            disabled={withdraw.isPending}
            onClick={() => withdraw.mutate({ path: { sme_id: smeId }, body: { reason } })}
          >
            {tr('Xác nhận rút', 'Confirm withdrawal')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            {tr('Hủy', 'Cancel')}
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="underline decoration-dotted underline-offset-4 hover:text-ink"
        >
          {tr('Rút chấp thuận sử dụng dữ liệu', 'Withdraw data consent')}
        </button>
      )}
      {withdraw.isError && <p className="mt-2 text-rose-ink">{localize(errorText(withdraw.error))}</p>}
    </div>
  );
}
