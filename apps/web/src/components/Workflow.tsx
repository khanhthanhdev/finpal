import type { ReactNode } from 'react';
import { tr } from '../lang';
import { terms } from '../terms';
import { BADGE_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { cardClass } from '../ui/Card';
import { cx } from '../ui/cx';
import { useScrollStep } from '../useScrollStep';
import { STEPS } from './CustomerView';
import { Key } from './Key';

// The customer's five steps on the public page, each with a drawing of its screen. The drawings hold no figures:
// they are examples, and a figure can only come from the engine.

const CONSENTS = [
  [tr('Thông tin tín dụng tại CIC', 'Credit information at CIC'), true],
  [tr('Tài khoản, công nợ và hóa đơn', 'Accounts, receivables, payables and invoices'), true],
  [tr('Tờ khai thuế và hóa đơn điện tử', 'Tax returns and e-invoices'), false],
] as const;

const DOCUMENT_STATUS = terms.trang_thai_giay_to_cho_khach_hang;
const DOCUMENTS = [
  [
    tr('Sao kê tài khoản 12 tháng gần nhất', 'Account statements for the last 12 months'),
    DOCUMENT_STATUS.co_san,
    'neutral',
  ],
  [tr('Tờ khai thuế 12 tháng gần nhất', 'Tax returns for the last 12 months'), DOCUMENT_STATUS.da_xac_minh, 'ok'],
  [tr('Hợp đồng hoặc đơn hàng đã ký', 'Signed contracts or orders'), DOCUMENT_STATUS.hen_nop, 'neutral'],
  [tr('Văn bản xác nhận của nhà cung cấp', 'Written confirmation from a supplier'), DOCUMENT_STATUS.thieu, 'warn'],
] as const;

const REVIEW = [
  [tr('Tính số liệu từ dữ liệu của bạn', 'Figures worked out from your data'), 'done'],
  [tr('Trợ lý AI soạn bản nháp', 'AI assistant drafts the advice'), 'done'],
  [tr('Chuyên viên rà soát và duyệt', 'Relationship manager reviews and approves'), 'now'],
  [tr('Gửi bản tư vấn cho bạn', 'The advice is sent to you'), 'next'],
] as const;

const ADVICE = terms.ket_luan_cho_khach_hang.tai_tro_thieu_hut;

const ROW = 'flex items-center gap-3 rounded-control px-3 py-3 text-label';

const SCREENS: { text: string; phrase: string; screen: ReactNode }[] = [
  {
    text: tr(
      'Nhập mã số thuế để tìm hồ sơ đã có tại ngân hàng, rồi nhập mã xác minh.',
      'Enter your tax code to find the case the bank already has, then a verification code.',
    ),
    phrase: tr('mã số thuế', 'tax code'),
    screen: (
      <div aria-hidden="true" className="space-y-5 text-label font-medium text-ink">
        <div>
          {tr('Mã số thuế', 'Tax code')}
          <div className="mt-2 flex h-control-lg items-center rounded-control px-4 tracking-widest shadow-focus">
            ••••••••••
          </div>
        </div>
        <div>
          {tr('Mã xác minh', 'Verification code')}
          <div className="mt-2 grid grid-cols-6 gap-2">
            {['a', 'b', 'c', 'd', 'e', 'f'].map((box, i) => (
              <span key={box} className="grid h-control-lg place-items-center rounded-control shadow-tile">
                {i < 4 && '•'}
              </span>
            ))}
          </div>
        </div>
      </div>
    ),
  },
  {
    text: tr(
      'Bạn chọn dữ liệu ngân hàng được dùng để tư vấn. Mỗi mục ghi rõ bắt buộc hay tùy chọn.',
      'You choose the data the bank may use to advise you. Each item says whether it is required or optional.',
    ),
    phrase: tr('Bạn chọn dữ liệu', 'You choose the data'),
    screen: (
      <ul className="space-y-2">
        {CONSENTS.map(([label, required]) => (
          <li key={label} className={cx(ROW, required ? 'shadow-tile' : 'bg-paper-sunken')}>
            <span
              className={cx(
                'grid size-5 shrink-0 place-items-center rounded-md text-caption',
                required ? 'bg-ink text-paper' : 'border border-line-strong bg-paper',
              )}
            >
              {required && '✓'}
            </span>
            <span className="flex-1">{label}</span>
            <Badge size="sm">{required ? tr('Bắt buộc', 'Required') : tr('Tùy chọn', 'Optional')}</Badge>
          </li>
        ))}
      </ul>
    ),
  },
  {
    text: tr(
      'Xem giấy tờ nào ngân hàng đã có và còn thiếu gì. Chưa có thì chọn ngày dự kiến nộp.',
      'See which documents the bank has and what is missing. If you do not have one yet, set a submission date.',
    ),
    phrase: tr('còn thiếu gì', 'what is missing'),
    screen: (
      <ul className="divide-y divide-line">
        {DOCUMENTS.map(([label, status, tone]) => (
          <li key={label} className="flex flex-col items-start gap-1.5 py-3 text-label first:pt-0 last:pb-0">
            {label}
            <Badge tone={tone}>{status}</Badge>
          </li>
        ))}
      </ul>
    ),
  },
  {
    text: tr(
      'Chuyên viên phụ trách đọc bản nháp, đối chiếu số liệu rồi mới duyệt. Chưa duyệt thì chưa gửi.',
      'Your relationship manager reads the draft and checks its figures before approving it. Nothing is sent before that.',
    ),
    phrase: tr('Chưa duyệt thì chưa gửi', 'Nothing is sent before that'),
    screen: (
      <ol className="space-y-1">
        {REVIEW.map(([label, status]) => (
          <li
            key={label}
            className={cx(ROW, status === 'now' && 'font-medium shadow-tile', status === 'next' && 'text-ink-muted')}
          >
            <span
              className={cx(
                'grid size-6 shrink-0 place-items-center rounded-full text-caption',
                status === 'done' && BADGE_TONES.ok,
                status === 'now' && 'bg-ink text-paper',
                status === 'next' && 'border border-line-strong',
              )}
            >
              {status === 'done' ? '✓' : status === 'now' ? '•' : ''}
            </span>
            {label}
          </li>
        ))}
      </ol>
    ),
  },
  {
    text: tr(
      'Bản tư vấn nêu kết luận, lý do và việc cần làm tiếp theo. Bạn trao đổi thêm với chuyên viên nếu cần.',
      'The advice gives the conclusion, the reasons and what to do next. You can discuss it with your relationship manager.',
    ),
    phrase: tr('kết luận, lý do và việc cần làm tiếp theo', 'the conclusion, the reasons and what to do next'),
    screen: (
      <div>
        <p className="text-display-sm">{terms.ket_luan.tai_tro_thieu_hut}</p>
        <p className="mt-3 text-label text-ink-soft">{ADVICE.meaning}</p>
        <div className="mt-5 rounded-control bg-paper-sunken p-4">
          <p className="text-label font-medium">{tr('Việc cần làm tiếp theo', 'What to do next')}</p>
          <p className="mt-1 text-label text-ink-soft">{ADVICE.next}</p>
        </div>
      </div>
    ),
  },
];

function Screen({ index }: { index: number }) {
  return (
    <div className={cx(cardClass({ padding: 'lg', radius: 'panel' }), 'text-left text-ink')}>
      <p className="mb-5 border-b border-line pb-4 text-caption text-ink-muted">
        {tr(`Bước ${index + 1} trên ${STEPS.length}`, `Step ${index + 1} of ${STEPS.length}`)}
      </p>
      {SCREENS[index]?.screen}
    </div>
  );
}

/** The journey, told by scrolling. From lg the steps pass on the left while one frame stays in place on the right
 * and changes to the screen of the step at the middle of the window; below lg each step carries its own screen. */
export function Workflow() {
  const { ref, step } = useScrollStep<HTMLOListElement>();
  return (
    <div className="mt-12 grid gap-x-16 lg:mt-0 lg:grid-cols-[minmax(0,1fr)_28rem] xl:grid-cols-[minmax(0,1fr)_34rem]">
      <div className="relative">
        <span aria-hidden="true" className="absolute inset-y-0 left-5 w-px bg-ink-soft">
          <span className="fill-down absolute inset-0 bg-accent" />
        </span>
        <ol ref={ref}>
          {STEPS.map((label, i) => (
            <li key={label} className="relative flex gap-6 pb-16 last:pb-0 lg:min-h-[75vh] lg:items-center lg:pb-0">
              <span
                className={cx(
                  'grid size-10 shrink-0 place-items-center rounded-full text-label font-medium transition-colors duration-300',
                  i <= step ? 'bg-accent text-ink' : 'bg-ink-soft text-paper',
                )}
              >
                {i + 1}
              </span>
              <div
                className={cx(
                  'min-w-0 flex-1 transition-opacity duration-300 lg:max-w-md',
                  i !== step && 'lg:opacity-50',
                )}
              >
                <h3 className="text-display-md lg:text-display-lg xl:text-display-xl">{label}</h3>
                <p className="mt-3 text-body text-sand">
                  <Key text={SCREENS[i]?.text ?? ''} phrase={SCREENS[i]?.phrase ?? ''} look="lime" />
                </p>
                {/* From lg the pinned frame shows it; this copy stays for screen readers, which skip the frame. */}
                <div className="rise mt-6 lg:sr-only">
                  <Screen index={i} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden="true" className="hidden lg:block">
        <div className="sticky top-16 grid h-[calc(100vh-4rem)] items-center">
          {STEPS.map((label, i) => (
            <div
              key={label}
              className={cx(
                'col-start-1 row-start-1 transition-[opacity,translate,scale] duration-500 ease-soft motion-reduce:transition-none',
                i < step && '-translate-y-16 scale-95 opacity-0',
                i > step && 'translate-y-16 scale-95 opacity-0',
              )}
            >
              <Screen index={i} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
