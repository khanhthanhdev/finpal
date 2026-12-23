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
import { SideCard, STEPS, Stepper } from '../components/CustomerView';
import { tr } from '../lang';
import { localize, terms } from '../terms';
import { BADGE_TONES } from '../tokens';
import { Button, buttonClass } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { LangSwitch } from '../ui/LangSwitch';
import { Logo, Wordmark } from './AppLayout';

// SU-09: the public pages a business sees before it has a session: what the journey is, then the sign-up.

const STEP_HINTS = [
  tr('Nhập mã số thuế và mã xác minh.', 'Enter your tax code and verification code.'),
  tr('Chọn dữ liệu ngân hàng được dùng để tư vấn.', 'Choose the data the bank may use to advise you.'),
  tr('Báo giấy tờ đã có hoặc chọn ngày dự kiến nộp.', 'Report the documents you have or set a submission date.'),
  tr(
    'Chuyên viên phụ trách kiểm tra và duyệt nội dung tư vấn.',
    'Your relationship manager checks and approves the advice.',
  ),
  tr('Xem phương án được đề xuất và việc cần làm tiếp theo.', 'See the proposed option and what to do next.'),
];

const BENEFITS = [
  [
    tr('Biết khi nào thiếu tiền và vì sao', 'Know when cash runs short, and why'),
    tr(
      'Xem khoản chi nào đến hạn trước khi tiền về và giai đoạn thiếu tiền kéo dài bao lâu.',
      'See which payments fall due before money comes in, and how long the shortfall lasts.',
    ),
  ],
  [
    tr('So sánh phương án vốn', 'Compare funding options'),
    tr(
      'Xem chi phí, thời điểm có vốn và điều kiện của từng phương án.',
      'See the cost, funding date and conditions of each option.',
    ),
  ],
  [
    tr('Chuyên viên rà soát trước khi gửi', 'Reviewed before it reaches you'),
    tr(
      'Bạn có thể xem bản tư vấn sau khi chuyên viên duyệt và gửi.',
      'You can read the advice after your relationship manager approves and sends it.',
    ),
  ],
] as const;

const PREPARE = [
  tr(
    'Hợp đồng hoặc đơn hàng ghi rõ bên thanh toán, số tiền và ngày thu',
    'Contracts or orders stating the payer, amount and collection date',
  ),
  tr('Sao kê tài khoản 12 tháng gần nhất', 'Account statements for the last 12 months'),
  tr('Tờ khai thuế 12 tháng gần nhất', 'Tax returns for the last 12 months'),
  tr('Văn bản xác nhận của nhà cung cấp hoặc người mua', 'Written confirmation from a supplier or buyer'),
];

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
            variant="ghost"
            size="sm"
            className="bg-sand lg:bg-transparent"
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
        <p role="alert" className="col-span-2 self-center text-caption text-rose-ink">
          {tr('Chưa đăng nhập được.', 'Could not log in.')} {localize(errorText(signIn.error))}
        </p>
      )}
    </>
  );
}

function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper-sunken">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-paper px-4 py-3 sm:px-6 lg:px-page">
        <Link to="/welcome" className="flex items-center gap-3">
          <Logo />
          <Wordmark />
        </Link>
        {/* Below lg: logo, Đăng nhập and the language switch on one row, the two staff entries sharing the row below. From lg: one row. */}
        <span className="ml-auto flex items-center gap-3 lg:order-last lg:ml-0">
          <span className="hidden text-label text-ink-muted sm:inline">
            {tr('Đã có tài khoản?', 'Already have an account?')}
          </span>
          <Link to="/login" className={buttonClass({ variant: 'outline', size: 'sm' })}>
            {tr('Đăng nhập', 'Log in')}
          </Link>
          <LangSwitch />
        </span>
        <div className="order-last grid w-full grid-cols-2 gap-2 lg:order-none lg:ml-auto lg:flex lg:w-auto lg:gap-1">
          <StaffEntries />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-page">{children}</main>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return <p className={`rounded-tile px-5 py-4 text-label ${BADGE_TONES.warn}`}>{text}</p>;
}

/** SU-09: what the journey is, before the business signs up. */
export function WelcomePage() {
  return (
    <PublicShell>
      <div className="grid items-center gap-gutter lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div>
          <p className="eyebrow">{tr('Dành cho doanh nghiệp vừa và nhỏ', 'For small and medium-sized businesses')}</p>
          <h1 className="mt-4 text-display-lg sm:text-display-xl">
            {tr('Biết trước khi nào cần bổ sung vốn', 'Know ahead when you will need more capital')}
          </h1>
          <p className="mt-5 max-w-xl text-body text-ink-soft">
            {tr(
              'Xem dự báo dòng tiền và phương án vốn cho doanh nghiệp. Chuyên viên phụ trách rà soát trước khi gửi bản tư vấn.',
              "See your business's cash flow forecast and funding options. A relationship manager reviews the advice before it is sent.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/signup" className={buttonClass({ variant: 'primary', size: 'lg' })}>
              {tr('Tạo tài khoản', 'Create an account')}
            </Link>
            <Link to="/login" className={buttonClass({ variant: 'outline', size: 'lg' })}>
              {tr('Tôi đã có tài khoản', 'I already have an account')}
            </Link>
          </div>
        </div>
        <Card padding="lg">
          <h2 className="section-title">
            {tr(`${STEPS.length} bước để nhận bản tư vấn`, `${STEPS.length} steps to get your advice`)}
          </h2>
          <ol className="mt-5 space-y-4">
            {STEPS.map((label, i) => (
              <li key={label} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sand text-caption font-medium text-ink">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-label font-medium text-ink">{label}</span>
                  <span className="block text-caption text-ink-muted">{STEP_HINTS[i]}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="mt-10 grid gap-gutter md:grid-cols-3">
        {BENEFITS.map(([title, text]) => (
          <Card key={title}>
            <h3 className="text-title">{title}</h3>
            <p className="mt-2 text-label text-ink-muted">{text}</p>
          </Card>
        ))}
      </div>

      <Card padding="lg" className="mt-gutter">
        <h2 className="text-display-sm">{tr('Giấy tờ có thể cần', 'Documents you may need')}</h2>
        <p className="mt-2 text-label text-ink-muted">
          {tr(
            'Giấy tờ cụ thể phụ thuộc phương án vốn được đề xuất. Nếu chưa có đủ, bạn có thể chọn ngày dự kiến nộp và bổ sung sau.',
            "The exact documents depend on the proposed funding option. If you don't have them all, you can set a submission date and add them later.",
          )}
        </p>
        <ul className="mt-4 grid list-disc gap-x-8 gap-y-2 pl-5 text-label text-ink-soft sm:grid-cols-2">
          {PREPARE.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Card>

      <div className="mt-gutter">
        <Notice text={NOTICE} />
      </div>
    </PublicShell>
  );
}

/** BR-28, SU-09: step 1 of the journey. A business signs up, or signs in again, with its tax code and a one-time
 * code. The tax code only finds the case; the sandbox has no SMS or email, so the API returns the code to show. */
export function SignUpPage() {
  const options = useQuery(getSignInOptionsOptions());
  const codeRequired = options.data?.access_code_required ?? false;
  const [accessCode, setAccessCode] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [code, setCode] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const request = useMutation(requestCodeMutation());
  const verify = useMutation({
    ...verifyCodeMutation(),
    onSuccess: () => {
      queryClient.clear();
      navigate({ to: '/' });
    },
  });
  const sent = request.data;

  return (
    <PublicShell>
      <div className="space-y-gutter">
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
      </div>
    </PublicShell>
  );
}
