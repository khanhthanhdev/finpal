import {
  getSignInOptionsOptions,
  listDemoUsersOptions,
  requestCodeMutation,
  signInMutation,
  verifyCodeMutation,
} from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { errorText } from '../caseCache';
import { CashFlowSketch } from '../components/CashFlowSketch';
import { SideCard, STEPS, Stepper } from '../components/CustomerView';
import { Key } from '../components/Key';
import { Workflow } from '../components/Workflow';
import { tr } from '../lang';
import { useUi } from '../store';
import { localize, terms } from '../terms';
import { BADGE_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Button, buttonClass } from '../ui/Button';
import { Card, cardClass } from '../ui/Card';
import { cx } from '../ui/cx';
import { Input } from '../ui/Input';
import { LangSwitch } from '../ui/LangSwitch';
import { Logo, Wordmark } from './AppLayout';

// SU-09: the public pages a business sees before it has a session: what the journey is, then the sign-up.

const NO_INTEREST = tr('Không phát sinh lãi vay', 'No loan interest');
const COMPARISON = [
  [tr('Chi phí', 'Cost'), NO_INTEREST, tr('Lãi và phí theo sản phẩm', 'Interest and fees')],
  [
    tr('Thời điểm', 'Timing'),
    tr('Khi nhà cung cấp đồng ý', 'Once the supplier agrees'),
    tr('Sau khi ngân hàng thẩm định', 'After bank appraisal'),
  ],
  [
    tr('Điều kiện', 'Conditions'),
    tr('Văn bản xác nhận gia hạn', 'Written confirmation'),
    tr('Đủ giấy tờ và có nguồn trả nợ', 'Documents and a source of repayment'),
  ],
] as const;

const MEASURES = Object.values(terms.bien_phap_khong_vay);

const PROBLEM = tr(
  'Doanh nghiệp có lãi vẫn có thể hết tiền. Khoản chi đến hạn trước, khách trả tiền sau. Đến lúc nhận ra thì đã sát ngày phải trả.',
  'A profitable business can still run out of cash. Payments fall due first, customers pay later. By the time you notice, the due date is close.',
);

// The words of PROBLEM that name the bad news, from the first to before the last.
const BAD_NEWS = tr([4, 9], [3, 9]) as [number, number];

const INDUSTRIES = [
  tr('Chế biến thực phẩm', 'Food processing'),
  tr('Dệt may gia công', 'Garment manufacturing'),
  tr('Logistics và vận tải', 'Logistics and transport'),
  tr('Phân phối hàng tiêu dùng', 'Consumer goods distribution'),
  tr('Nông sản', 'Agricultural produce'),
  tr('Cơ khí chế tạo', 'Mechanical engineering'),
  tr('Gỗ và nội thất', 'Wood and furniture'),
  tr('Bán lẻ trên sàn', 'Online marketplace retail'),
  tr('Xây dựng', 'Construction'),
  tr('Ẩm thực và đồ uống', 'Food and beverage'),
];

// What a business waits for, the money that would repay a loan, and the kind of funding that fits it.
const REPAYMENT = terms.nguon_tra_no;
const SITUATIONS = [
  [
    tr('Đã bán hàng, khách chưa trả', 'Sold, but not yet paid'),
    REPAYMENT.khoan_phai_thu,
    tr('Bao thanh toán, chiết khấu hóa đơn', 'Factoring, invoice discounting'),
  ],
  [
    tr('Có đơn hàng, cần vốn để làm', 'Won an order, need cash to fulfil it'),
    REPAYMENT.don_hang,
    tr('Tài trợ trước giao hàng', 'Pre-shipment finance'),
  ],
  [
    tr('Đã xuất hàng, chờ thanh toán', 'Shipped abroad, awaiting payment'),
    REPAYMENT.chung_tu_xuat,
    tr('Chiết khấu bộ chứng từ xuất khẩu', 'Export document discounting'),
  ],
  [
    tr('Bán trên sàn, chờ đối soát', 'Selling online, awaiting settlement'),
    REPAYMENT.san_tmdt,
    tr('Ứng doanh thu nhà bán trên sàn', 'Marketplace revenue advance'),
  ],
  [
    tr('Đầu tư vụ mùa, chờ thu hoạch', 'Invested in a season, awaiting harvest'),
    REPAYMENT.nong_san,
    tr('Vay thời vụ nông nghiệp', 'Seasonal farm loan'),
  ],
] as const;

const CONCLUSIONS = [
  [
    'ok',
    tr('Chưa cần vay', 'No loan needed'),
    terms.ket_luan_cho_khach_hang.khong_can_von.meaning,
    tr('có đủ tiền cho các khoản chi sắp tới', 'has enough cash for upcoming payments'),
  ],
  [
    'info',
    tr('Nên bổ sung vốn', 'Funding is proposed'),
    terms.ket_luan_cho_khach_hang.tai_tro_thieu_hut.meaning,
    tr('thiếu tiền trong một giai đoạn', 'short of cash for a period'),
  ],
  [
    'danger',
    tr('Chưa đề xuất vay', 'Borrowing is not proposed'),
    terms.ket_luan_cho_khach_hang.khong_nen_vay_khong_nguon_tra_no.meaning,
    tr('vay lúc này có rủi ro', 'borrowing now is risky'),
  ],
] as const;

const ROLES = [
  [
    tr('Quy tắc tính số.', 'Rules work out the figures.'),
    tr(
      'Mọi con số được tính từ dữ liệu bạn cho phép, theo quy tắc của ngân hàng. Con số nào cũng truy được về nguồn.',
      "Every figure comes from the data you allow, under the bank's rules, and can be traced to its source.",
    ),
    tr('Con số nào cũng truy được về nguồn', 'can be traced to its source'),
  ],
  [
    tr('AI viết lời giải thích.', 'AI writes the explanation.'),
    tr(
      'Trợ lý AI diễn giải các con số thành bản nháp dễ đọc. AI không tự tính và không tự đặt ra con số.',
      'The AI assistant turns the figures into a readable draft. It does not calculate or make up any figure.',
    ),
    tr('AI không tự tính và không tự đặt ra con số', 'does not calculate or make up any figure'),
  ],
  [
    tr('Chuyên viên quyết định gửi.', 'A person decides to send it.'),
    tr(
      'Chuyên viên phụ trách sửa, trả lại hoặc duyệt bản nháp. Bạn chỉ nhận bản đã được duyệt.',
      'Your relationship manager edits, returns or approves the draft. You only receive approved advice.',
    ),
    tr('Bạn chỉ nhận bản đã được duyệt', 'You only receive approved advice'),
  ],
] as const;

const PROTECTIONS = [
  [
    tr('Có chấp thuận mới dùng', 'Used only with consent'),
    tr('Hồ sơ chỉ được phân tích sau khi bạn cho phép.', 'Your case is analysed only after you allow it.'),
    tr('sau khi bạn cho phép', 'only after you allow it'),
  ],
  [
    tr('Che thông tin trước khi gửi AI', 'Masked before it reaches the AI'),
    tr(
      'Tên doanh nghiệp, mã số thuế và số tài khoản được che.',
      'Your business name, tax code and account numbers are masked.',
    ),
    tr('Tên doanh nghiệp, mã số thuế và số tài khoản', 'business name, tax code and account numbers'),
  ],
  [
    tr('Tách riêng từng doanh nghiệp', 'Kept apart from other businesses'),
    tr('Hồ sơ của bạn không lẫn dữ liệu khách hàng khác.', "Your case never mixes in another customer's data."),
    tr('không lẫn dữ liệu', 'never mixes in'),
  ],
  [
    tr('Rút chấp thuận được', 'Consent you can withdraw'),
    tr('Khi bạn rút, hồ sơ dừng lại và bản tư vấn được ẩn.', 'When you do, the case stops and the advice is hidden.'),
    tr('hồ sơ dừng lại', 'the case stops'),
  ],
] as const;

const QUESTIONS = [
  [
    tr('Tạo tài khoản có phải là đăng ký vay không?', 'Is creating an account a loan application?'),
    tr(
      'Không. Bạn nhận tư vấn về dòng tiền và phương án vốn. Ngân hàng chỉ quyết định việc cho vay sau khi thẩm định hồ sơ.',
      'No. You get advice on your cash flow and funding options. The bank decides on lending only after appraising your case.',
    ),
    tr('Không.', 'No.'),
  ],
  [
    tr('Mã số thuế được dùng để làm gì?', 'What is my tax code used for?'),
    tr(
      'Mã số thuế chỉ dùng để tìm hồ sơ doanh nghiệp đã có tại ngân hàng và không được lưu lại.',
      'Your tax code is only used to find the business case the bank already has, and is not stored.',
    ),
    tr('không được lưu lại', 'is not stored'),
  ],
  [
    tr('Tôi có rút chấp thuận sử dụng dữ liệu được không?', 'Can I withdraw my data consent?'),
    tr(
      'Được. Bạn rút chấp thuận ngay trên trang hồ sơ của mình. Khi đó hồ sơ tư vấn dừng lại và bản tư vấn được ẩn.',
      'Yes, on your own case page. Your advisory case then stops and the advice is hidden.',
    ),
    tr('Được.', 'Yes'),
  ],
  [
    tr('Chưa đủ giấy tờ thì có bắt đầu được không?', "Can I start if I don't have every document?"),
    tr(
      'Được. Giấy tờ cụ thể phụ thuộc phương án vốn được đề xuất. Bạn có thể chọn ngày dự kiến nộp và bổ sung sau.',
      'Yes. The exact documents depend on the proposed funding option. You can set a submission date and add them later.',
    ),
    tr('Được.', 'Yes.'),
  ],
  [
    tr('Ai viết bản tư vấn?', 'Who writes the advice?'),
    tr(
      'Trợ lý AI soạn bản nháp từ số liệu đã tính. Chuyên viên phụ trách rà soát, duyệt rồi mới gửi cho bạn.',
      'An AI assistant drafts it from figures already worked out. Your relationship manager reviews and approves it before it is sent.',
    ),
    tr('Chuyên viên phụ trách rà soát, duyệt', 'Your relationship manager reviews and approves it'),
  ],
] as const;

const SECTIONS = [
  ['steps', tr('Cách hoạt động', 'How it works')],
  ['options', tr('Phương án vốn', 'Funding options')],
  ['data', tr('Dữ liệu của bạn', 'Your data')],
  ['faq', tr('Câu hỏi thường gặp', 'FAQ')],
] as const;

const NOTICE = terms.loi_nhac_khi_tao_tai_khoan;

// The staff a visitor can enter as, by the role the API gives each demo user: the label, then a shorter one for
// a phone, where the two share a row.
const STAFF_ENTRIES = [
  ['rm', tr('Tôi là RM', "I'm an RM"), tr('Tôi là RM', "I'm an RM")],
  [
    'tham_dinh',
    tr('Tôi là chuyên viên thẩm định', "I'm a credit appraiser"),
    tr('Tôi là thẩm định', "I'm an appraiser"),
  ],
] as const;

/** One button per staff role: signs in as that role's demo user and opens their workspace. When the demo
 * needs an access code, the login page asks for it with only that user listed. */
function StaffEntries() {
  const users = useQuery(listDemoUsersOptions());
  const options = useQuery(getSignInOptionsOptions());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signIn = useMutation({
    ...signInMutation(),
    onSuccess: () => {
      queryClient.clear(); // nothing cached for the previous user survives
      navigate({ to: '/' });
    },
  });
  return (
    <>
      {STAFF_ENTRIES.map(([role, label, short]) => {
        const user = users.data?.find((u) => u.role === role);
        return (
          <Button
            key={role}
            variant="inverse"
            size="sm"
            aria-label={label}
            disabled={!user || !options.data || signIn.isPending}
            onClick={() => {
              if (!user) return;
              if (options.data?.access_code_required) navigate({ to: '/login', search: { as: user.id } });
              else signIn.mutate({ body: { user_id: user.id } });
            }}
          >
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
          </Button>
        );
      })}
      {signIn.isError && (
        <p role="alert" className="text-caption text-rose">
          {tr('Chưa đăng nhập được.', 'Could not log in.')} {localize(errorText(signIn.error))}
        </p>
      )}
    </>
  );
}

function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper-sunken">
      <div className="flex flex-wrap items-center justify-center gap-x-2 bg-ink px-4 py-1 text-paper">
        <span className="hidden text-caption text-sand-strong sm:inline">
          {tr('Bản demo cho nhân viên ngân hàng:', 'Demo for bank staff:')}
        </span>
        <StaffEntries />
      </div>
      <header className="sticky top-0 z-20 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-page">
          <Link to="/welcome" className="flex items-center gap-3">
            <Logo />
            <Wordmark />
          </Link>
          <nav aria-label={tr('Các phần của trang', 'Page sections')} className="hidden lg:flex xl:ml-8 xl:gap-1">
            {SECTIONS.map(([id, label]) => (
              <Link key={id} to="/welcome" hash={id} className={buttonClass({ variant: 'ghost', size: 'sm' })}>
                {label}
              </Link>
            ))}
          </nav>
          <span className="ml-auto flex items-center gap-2">
            <LangSwitch />
            <Link to="/login" className={buttonClass({ variant: 'outline', size: 'sm' })}>
              {tr('Đăng nhập', 'Log in')}
            </Link>
            <span className="hidden sm:block">
              <Link to="/signup" className={buttonClass({ variant: 'primary', size: 'sm' })}>
                {tr('Tạo tài khoản', 'Create an account')}
              </Link>
            </span>
          </span>
        </div>
      </header>
      {children}
    </div>
  );
}

/** Starts the sign-up from the public page: carries the tax code to the form there, which asks for the code. */
function TaxCodeForm() {
  const taxCode = useUi((s) => s.taxCode);
  const setTaxCode = useUi((s) => s.setTaxCode);
  const navigate = useNavigate();
  return (
    <form
      className="mx-auto flex w-full max-w-lg flex-col gap-1.5 rounded-tile bg-paper p-1.5 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: '/signup' });
      }}
    >
      <Input
        size="lg"
        value={taxCode}
        onChange={(e) => setTaxCode(e.target.value)}
        aria-label={tr('Mã số thuế', 'Tax code')}
        placeholder={tr('Mã số thuế doanh nghiệp', 'Your business tax code')}
      />
      <Button type="submit" variant="accent" size="lg">
        {tr('Tạo tài khoản', 'Create an account')}
      </Button>
    </form>
  );
}

/** SU-09: what the journey is, before the business signs up. The screens drawn here hold no figures: they are
 * examples, and a figure can only come from the engine. */
export function WelcomePage() {
  return (
    <PublicShell>
      {/* Clip, not hidden: hidden would become the box that scroll effects and sticky parts follow. */}
      <main className="overflow-x-clip">
        <section className="bg-brand px-4 pt-12 pb-52 text-center text-paper sm:px-6 sm:pt-14">
          <h1 className="mx-auto max-w-4xl text-balance text-display-2xl">
            <Key
              text={tr('Biết trước khi nào cần bổ sung vốn', 'Know ahead when you will need more capital')}
              phrase={tr('Biết trước', 'Know ahead')}
              look="lime"
            />
          </h1>
          <p className="mx-auto mt-5 mb-8 max-w-xl text-balance text-body text-sky">
            <Key
              text={tr(
                'Dự báo dòng tiền 26 tuần và phương án vốn cho doanh nghiệp vừa và nhỏ, có chuyên viên rà soát trước khi gửi.',
                'A 26-week cash flow forecast and funding options for small and medium-sized businesses, reviewed by a relationship manager.',
              )}
              phrase={tr('Dự báo dòng tiền 26 tuần', '26-week cash flow forecast')}
              look="light"
            />
          </p>
          <TaxCodeForm />
          <p className="mx-auto mt-4 max-w-lg text-balance text-caption text-sky">
            <Key text={NOTICE} phrase={tr('không phải để đăng ký vay', 'not to apply for a loan')} look="light" />
          </p>
        </section>
        <div className="mx-auto -mt-44 max-w-6xl px-4 sm:px-6 lg:px-page">
          <CashFlowSketch />
        </div>

        <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:px-page lg:py-40">
          <p className="light-words text-display-lg leading-tight sm:text-display-2xl">
            {PROBLEM.split(' ').map((word, i, words) => {
              const bad = i >= BAD_NEWS[0] && i < BAD_NEWS[1];
              // The words light up in turn while the paragraph crosses the middle half of the window.
              const from = 25 + (i / words.length) * 35;
              return (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: the words never change
                  key={i}
                  className={cx('light-word', bad && 'text-rose-ink')}
                  style={{ animationRange: `cover ${from}% cover ${from + 6}%` }}
                >
                  {word}{' '}
                </span>
              );
            })}
          </p>
        </section>

        <section id="steps" className="scroll-mt-16 bg-ink text-paper">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-page lg:pt-28 lg:pb-0">
            <h2 className="rise max-w-3xl text-balance text-display-lg sm:text-display-xl">
              {tr(`${STEPS.length} bước để nhận bản tư vấn`, `${STEPS.length} steps to get your advice`)}
            </h2>
            <Workflow />
          </div>
        </section>

        <section id="options" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-20 sm:px-6 lg:px-page lg:py-32">
          <h2 className="rise max-w-3xl text-balance text-display-lg sm:text-display-xl">
            {tr('Hiểu dòng tiền trước khi vay.', 'Understand your cash before you borrow.')}{' '}
            <span className="text-ink-muted">
              <Key
                text={tr('Vay chỉ là một trong các cách.', 'A loan is only one of the options.')}
                phrase={tr('một trong các cách', 'one of the options')}
                look="marker"
              />
            </span>
          </h2>
          <div className="mt-12 grid gap-gutter lg:grid-cols-12">
            <Card padding="lg" radius="panel" className="rise lg:col-span-5">
              <h3 className="text-display-md">
                <Key
                  text={tr('Thử cách không cần vay trước', 'Try what needs no loan first')}
                  phrase={tr('không cần vay', 'no loan')}
                  look="marker"
                />
              </h3>
              <ul className="mt-6 divide-y divide-line border-t border-line">
                {MEASURES.map((measure) => (
                  <li key={measure} className="py-5 text-title last:pb-0">
                    {measure}
                  </li>
                ))}
              </ul>
            </Card>
            <Card padding="lg" radius="panel" className="rise lg:col-span-7">
              <h3 className="text-display-md">{tr('Rồi so sánh trên cùng tiêu chí', 'Then compare like with like')}</h3>
              <table className="mt-4 w-full table-fixed text-left text-caption sm:text-label">
                <thead>
                  <tr className="align-bottom">
                    <td className="w-18 sm:w-24" />
                    <th scope="col" className="p-2 font-medium text-ink sm:p-3">
                      {tr('Nhà cung cấp gia hạn', 'Supplier extends terms')}
                    </th>
                    <th scope="col" className="p-2 font-medium text-ink sm:p-3">
                      {tr('Vay vốn lưu động', 'Working capital loan')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map(([label, ...cells]) => (
                    <tr key={label} className="border-t border-line align-top">
                      <th scope="row" className="py-4 font-normal text-ink-muted">
                        {label}
                      </th>
                      {cells.map((cell) => (
                        <td key={cell} className="p-2 py-4 text-ink-soft sm:px-3">
                          {cell === NO_INTEREST ? <Badge tone="ok">{cell}</Badge> : cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </section>

        <section className="border-y border-line bg-paper py-20 lg:py-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-page">
            <h2 className="rise max-w-3xl text-balance text-display-lg sm:text-display-xl">
              <Key
                text={tr('Mỗi doanh nghiệp chờ tiền theo một cách', 'Every business waits for money in its own way')}
                phrase={tr('chờ tiền', 'waits for money')}
                look="marker"
              />
            </h2>
          </div>
          <div className="mt-10">
            <ul className="drift gap-x-10 gap-y-2 px-4 text-display-lg text-ink-faint sm:px-6">
              {INDUSTRIES.map((industry) => (
                <li key={industry} className="shrink-0">
                  {industry}
                </li>
              ))}
            </ul>
          </div>
          <div className="mx-auto mt-14 max-w-6xl px-4 sm:px-6 lg:px-page">
            <ul className="divide-y divide-line border-y border-line">
              {SITUATIONS.map(([situation, source, funding]) => (
                <li
                  key={situation}
                  className="rise grid gap-x-8 gap-y-3 py-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1fr)] md:items-baseline"
                >
                  <h3 className="text-display-sm sm:text-display-md">{situation}</h3>
                  <p className="text-label text-ink">
                    <span className="block text-caption text-ink-muted">
                      {tr('Nguồn tiền trả nợ', 'Source of repayment')}
                    </span>
                    <span className="mt-1 block">
                      <Badge tone="info">{source}</Badge>
                    </span>
                  </p>
                  <p className="text-label text-ink">
                    <span className="block text-caption text-ink-muted">
                      {tr('Hình thức vốn có thể phù hợp', 'Funding that may fit')}
                    </span>
                    <span className="mt-1 block text-title">{funding}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-page lg:py-32">
          <h2 className="rise max-w-3xl text-balance text-display-lg sm:text-display-xl">
            <Key
              text={tr('Chưa nên vay thì bản tư vấn sẽ nói rõ', "If you shouldn't borrow yet, the advice says so")}
              phrase={tr('bản tư vấn sẽ nói rõ', 'the advice says so')}
              look="marker"
            />
          </h2>
          <div className="mt-12 grid gap-gutter md:grid-cols-3">
            {CONCLUSIONS.map(([tone, title, meaning, phrase]) => (
              <Card key={title} as="article" padding="lg" radius="panel" className="rise">
                <h3 className={cx('inline-block rounded-control px-3 py-1.5 text-display-md', BADGE_TONES[tone])}>
                  {title}
                </h3>
                <p className="mt-5 text-body text-ink-soft">
                  <Key text={meaning} phrase={phrase} />
                </p>
              </Card>
            ))}
          </div>
        </section>

        <section id="data" className="scroll-mt-16 border-y border-line bg-paper">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-page lg:py-32">
            <div className="space-y-12 lg:space-y-16">
              {ROLES.map(([title, text, phrase]) => (
                <div key={title} className="rise grid items-end gap-x-12 gap-y-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
                  <h2 className="text-balance text-display-lg sm:text-display-2xl">
                    <Key text={title} phrase={tr('Chuyên viên', 'A person')} look="marker" />
                  </h2>
                  <p className="text-body text-ink-soft">
                    <Key text={text} phrase={phrase} />
                  </p>
                </div>
              ))}
            </div>
            <ul className="mt-16 grid gap-gutter sm:grid-cols-2 lg:mt-24 lg:grid-cols-4">
              {PROTECTIONS.map(([title, text, phrase]) => (
                <li key={title} className={cx(cardClass({ tone: 'oat', padding: 'lg' }), 'rise')}>
                  <h3 className="text-title">{title}</h3>
                  <p className="mt-2 text-label text-ink-muted">
                    <Key text={text} phrase={phrase} />
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="faq"
          className="mx-auto grid max-w-6xl scroll-mt-16 gap-x-12 gap-y-8 px-4 py-20 sm:px-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:px-page lg:py-28"
        >
          <h2 className="text-balance text-display-lg sm:text-display-xl">
            {tr('Câu hỏi thường gặp', 'Common questions')}
          </h2>
          <div className="divide-y divide-line-strong border-y border-line-strong">
            {QUESTIONS.map(([question, answer, phrase], i) => (
              // The first answer, that this is no loan application, is the one nobody should miss.
              <details key={question} open={i === 0}>
                <summary className="cursor-pointer py-5 text-title">{question}</summary>
                <p className="max-w-2xl pb-6 pl-[1em] text-body text-ink-soft">
                  <Key text={answer} phrase={phrase} />
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="bg-brand px-4 py-20 text-center text-paper sm:px-6 lg:py-28">
          <h2 className="mx-auto mb-8 max-w-3xl text-balance text-display-lg sm:text-display-xl">
            <Key
              text={tr('Bắt đầu bằng mã số thuế', 'Start with your tax code')}
              phrase={tr('mã số thuế', 'your tax code')}
              look="lime"
            />
          </h2>
          <TaxCodeForm />
        </section>
      </main>

      <footer className="bg-ink text-paper">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[minmax(0,1fr)_14rem_12rem] lg:px-page">
          <div className="sm:col-span-2 lg:col-span-1">
            <p className="text-display-md">Finpal</p>
            <p className="mt-3 max-w-sm text-caption text-sand-strong">{terms.loi_nhac_phap_ly}</p>
          </div>
          <nav aria-label={tr('Tìm hiểu', 'Learn more')} className="flex flex-col items-start gap-1">
            {SECTIONS.map(([id, label]) => (
              <Link
                key={id}
                to="/welcome"
                hash={id}
                className={cx(buttonClass({ variant: 'inverse', size: 'sm' }), '-ml-3')}
              >
                {label}
              </Link>
            ))}
          </nav>
          <nav aria-label={tr('Tài khoản', 'Account')} className="flex flex-col items-start gap-1">
            <Link to="/signup" className={cx(buttonClass({ variant: 'inverse', size: 'sm' }), '-ml-3')}>
              {tr('Tạo tài khoản', 'Create an account')}
            </Link>
            <Link to="/login" className={cx(buttonClass({ variant: 'inverse', size: 'sm' }), '-ml-3')}>
              {tr('Đăng nhập', 'Log in')}
            </Link>
          </nav>
        </div>
      </footer>
    </PublicShell>
  );
}

/** BR-28, SU-09: step 1 of the journey. A business signs up, or signs in again, with its tax code and a one-time
 * code. The tax code only finds the case; the sandbox has no SMS or email, so the API returns the code to show. */
export function SignUpPage() {
  const options = useQuery(getSignInOptionsOptions());
  const codeRequired = options.data?.access_code_required ?? false;
  const [accessCode, setAccessCode] = useState('');
  const taxCode = useUi((s) => s.taxCode);
  const setTaxCode = useUi((s) => s.setTaxCode);
  const [code, setCode] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const request = useMutation(requestCodeMutation());
  const verify = useMutation({
    ...verifyCodeMutation(),
    onSuccess: () => {
      setTaxCode('');
      queryClient.clear();
      navigate({ to: '/' });
    },
  });
  const sent = request.data;

  return (
    <PublicShell>
      <main className="mx-auto max-w-6xl space-y-gutter px-4 py-10 sm:px-6 lg:px-page">
        <Stepper step={1} />
        <div className="grid items-start gap-gutter xl:grid-cols-[minmax(0,1fr)_20rem]">
          <Card padding="lg">
            <h1 className="text-display-md">{tr('Tạo tài khoản doanh nghiệp', 'Create a business account')}</h1>
            <p className="mt-2 text-label text-ink-muted">
              {tr(
                'Nhập mã số thuế để tìm hồ sơ doanh nghiệp. Trong bản demo, mã xác minh hiện ngay trên trang này.',
                'Enter your tax code to find your business case. In this demo, the verification code appears on this page.',
              )}
            </p>
            {!sent ? (
              <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  request.mutate({ body: { tax_code: taxCode, access_code: codeRequired ? accessCode : undefined } });
                }}
              >
                {codeRequired && (
                  <label className="block">
                    <span className="text-label font-medium text-ink">
                      {tr('Mã truy cập bản demo', 'Demo access code')}
                    </span>
                    <Input
                      type="password"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder={tr('Nhập mã truy cập', 'Enter the access code')}
                      className="mt-2"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="text-label font-medium text-ink">{tr('Mã số thuế', 'Tax code')}</span>
                  <Input
                    value={taxCode}
                    onChange={(e) => setTaxCode(e.target.value)}
                    placeholder={tr('Nhập mã số thuế', 'Enter your tax code')}
                    className="mt-2"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary" size="lg" disabled={!taxCode.trim() || request.isPending}>
                    {request.isPending
                      ? tr('Đang tạo mã xác minh…', 'Creating your code…')
                      : tr('Lấy mã xác minh', 'Get verification code')}
                  </Button>
                  <span className="text-caption text-ink-muted">
                    {tr(
                      'Mã xác minh gồm 6 chữ số và chỉ dùng một lần.',
                      'The code has 6 digits and can be used only once.',
                    )}
                  </span>
                </div>
              </form>
            ) : (
              <form
                className="mt-6 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  verify.mutate({ body: { challenge_id: sent.challenge_id, code } });
                }}
              >
                <p className={`rounded-control px-3.5 py-2.5 text-label ${BADGE_TONES.info}`}>
                  {tr(
                    'Bản demo không gửi SMS hoặc email. Mã xác minh của bạn:',
                    'This demo sends no SMS or email. Your verification code:',
                  )}{' '}
                  <span className="font-mono font-medium">{sent.demo_code}</span>
                </p>
                <label className="block">
                  <span className="text-label font-medium text-ink">{tr('Mã xác minh', 'Verification code')}</span>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder={tr('Nhập 6 chữ số', 'Enter 6 digits')}
                    className="mt-2"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary" size="lg" disabled={!code.trim() || verify.isPending}>
                    {tr('Xác minh và tiếp tục', 'Verify and continue')}
                  </Button>
                  <Button variant="ghost" onClick={() => request.reset()}>
                    {tr('Nhập lại mã số thuế', 'Re-enter tax code')}
                  </Button>
                </div>
              </form>
            )}
            {(request.isError || verify.isError) && (
              <p className={`mt-4 rounded-control px-3.5 py-2.5 text-label ${BADGE_TONES.danger}`}>
                {localize(errorText(request.isError ? request.error : verify.error))}
              </p>
            )}
          </Card>
          <aside className="space-y-gutter">
            <SideCard title={tr('Vì sao cần mã số thuế', 'Why we ask for your tax code')}>
              <p className="text-label text-ink-soft">
                {tr(
                  'Mã số thuế chỉ dùng để tìm hồ sơ doanh nghiệp đã có tại ngân hàng và không được lưu lại.',
                  'Your tax code is only used to find the business case the bank already has, and is not stored.',
                )}
              </p>
            </SideCard>
            <Card tone="oat">
              <h3 className="text-label font-medium text-ink">
                {tr('Chưa có chuyên viên phụ trách?', 'No relationship manager yet?')}
              </h3>
              <p className="mt-1 text-caption text-ink-muted">
                {tr(
                  'Ngân hàng phân công chuyên viên phụ trách hồ sơ sau khi bạn tạo tài khoản.',
                  'The bank assigns a relationship manager to your case after you create an account.',
                )}
              </p>
            </Card>
          </aside>
        </div>
      </main>
    </PublicShell>
  );
}
