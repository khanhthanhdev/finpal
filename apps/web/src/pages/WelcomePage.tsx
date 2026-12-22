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
import terms from '../../../../packages/engine/engine/terms.vi.json';
import { errorText } from '../caseCache';
import { SideCard, STEPS, Stepper } from '../components/CustomerView';
import { BADGE_TONES } from '../tokens';
import { Button, buttonClass } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { Logo, Wordmark } from './AppLayout';

// SU-09: the public pages a business sees before it has a session: what the journey is, then the sign-up.

const STEP_HINTS = [
  'Nhập mã số thuế và mã xác minh.',
  'Chọn dữ liệu ngân hàng được dùng để tư vấn.',
  'Báo giấy tờ đã có hoặc chọn ngày dự kiến nộp.',
  'Chuyên viên phụ trách kiểm tra và duyệt nội dung tư vấn.',
  'Xem phương án được đề xuất và việc cần làm tiếp theo.',
];

const BENEFITS = [
  [
    'Biết khi nào thiếu tiền và vì sao',
    'Xem khoản chi nào đến hạn trước khi tiền về và giai đoạn thiếu tiền kéo dài bao lâu.',
  ],
  ['So sánh phương án vốn', 'Xem chi phí, thời điểm có vốn và điều kiện của từng phương án.'],
  ['Chuyên viên rà soát trước khi gửi', 'Bạn có thể xem bản tư vấn sau khi chuyên viên duyệt và gửi.'],
] as const;

const PREPARE = [
  'Hợp đồng hoặc đơn hàng ghi rõ bên thanh toán, số tiền và ngày thu',
  'Sao kê tài khoản 12 tháng gần nhất',
  'Tờ khai thuế 12 tháng gần nhất',
  'Văn bản xác nhận của nhà cung cấp hoặc người mua',
];

const NOTICE = terms.loi_nhac_khi_tao_tai_khoan;

// The staff a visitor can enter as, by the role the API gives each demo user: the label, then a shorter one for
// a phone, where the two share a row.
const STAFF_ENTRIES = [
  ['rm', 'Tôi là RM', 'Tôi là RM'],
  ['tham_dinh', 'Tôi là chuyên viên thẩm định', 'Tôi là thẩm định'],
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
          Chưa đăng nhập được. {errorText(signIn.error)}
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
        {/* Below lg: logo and Đăng nhập on one row, the two staff entries sharing the row below. From lg: one row. */}
        <span className="ml-auto flex items-center gap-3 lg:order-last lg:ml-0">
          <span className="hidden text-label text-ink-muted sm:inline">Đã có tài khoản?</span>
          <Link to="/login" className={buttonClass({ variant: 'outline', size: 'sm' })}>
            Đăng nhập
          </Link>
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
          <p className="eyebrow">Dành cho doanh nghiệp vừa và nhỏ</p>
          <h1 className="mt-4 text-display-lg sm:text-display-xl">Biết trước khi nào cần bổ sung vốn</h1>
          <p className="mt-5 max-w-xl text-body text-ink-soft">
            Xem dự báo dòng tiền và phương án vốn cho doanh nghiệp. Chuyên viên phụ trách rà soát trước khi gửi bản tư
            vấn.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/signup" className={buttonClass({ variant: 'primary', size: 'lg' })}>
              Tạo tài khoản
            </Link>
            <Link to="/login" className={buttonClass({ variant: 'outline', size: 'lg' })}>
              Tôi đã có tài khoản
            </Link>
          </div>
        </div>
        <Card padding="lg">
          <h2 className="section-title">{STEPS.length} bước để nhận bản tư vấn</h2>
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
        <h2 className="text-display-sm">Giấy tờ có thể cần</h2>
        <p className="mt-2 text-label text-ink-muted">
          Giấy tờ cụ thể phụ thuộc phương án vốn được đề xuất. Nếu chưa có đủ, bạn có thể chọn ngày dự kiến nộp và bổ
          sung sau.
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
            <h1 className="text-display-md">Tạo tài khoản doanh nghiệp</h1>
            <p className="mt-2 text-label text-ink-muted">
              Nhập mã số thuế để tìm hồ sơ doanh nghiệp. Trong bản demo, mã xác minh hiện ngay trên trang này.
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
                    <span className="text-label font-medium text-ink">Mã truy cập bản demo</span>
                    <Input
                      type="password"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder="Nhập mã truy cập"
                      className="mt-2"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="text-label font-medium text-ink">Mã số thuế</span>
                  <Input
                    value={taxCode}
                    onChange={(e) => setTaxCode(e.target.value)}
                    placeholder="Nhập mã số thuế"
                    className="mt-2"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary" size="lg" disabled={!taxCode.trim() || request.isPending}>
                    {request.isPending ? 'Đang tạo mã xác minh…' : 'Lấy mã xác minh'}
                  </Button>
                  <span className="text-caption text-ink-muted">Mã xác minh gồm 6 chữ số và chỉ dùng một lần.</span>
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
                  Bản demo không gửi SMS hoặc email. Mã xác minh của bạn:{' '}
                  <span className="font-mono font-medium">{sent.demo_code}</span>
                </p>
                <label className="block">
                  <span className="text-label font-medium text-ink">Mã xác minh</span>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Nhập 6 chữ số"
                    className="mt-2"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary" size="lg" disabled={!code.trim() || verify.isPending}>
                    Xác minh và tiếp tục
                  </Button>
                  <Button variant="ghost" onClick={() => request.reset()}>
                    Nhập lại mã số thuế
                  </Button>
                </div>
              </form>
            )}
            {(request.isError || verify.isError) && (
              <p className={`mt-4 rounded-control px-3.5 py-2.5 text-label ${BADGE_TONES.danger}`}>
                {errorText(request.isError ? request.error : verify.error)}
              </p>
            )}
          </Card>
          <aside className="space-y-gutter">
            <SideCard title="Vì sao cần mã số thuế">
              <p className="text-label text-ink-soft">
                Mã số thuế chỉ dùng để tìm hồ sơ doanh nghiệp đã có tại ngân hàng và không được lưu lại.
              </p>
            </SideCard>
            <Card tone="oat">
              <h3 className="text-label font-medium text-ink">Chưa có chuyên viên phụ trách?</h3>
              <p className="mt-1 text-caption text-ink-muted">
                Ngân hàng phân công chuyên viên phụ trách hồ sơ sau khi bạn tạo tài khoản.
              </p>
            </Card>
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}
