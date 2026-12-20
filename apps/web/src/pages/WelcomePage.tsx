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
import { BADGE_TONES } from '../tokens';
import { Button, buttonClass } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { Logo } from './AppLayout';

// SU-09: the public pages a business sees before it has a session: what the journey is, then the sign-up.

const STEP_HINTS = [
  'Nhập mã số thuế, nhận mã xác minh.',
  'Chọn từng loại dữ liệu ngân hàng được dùng.',
  'Đánh dấu giấy tờ đã có, mục chưa có thì hẹn ngày nộp.',
  'Chuyên viên kiểm tra trước khi bạn nhận kết quả.',
  'Đọc bản tư vấn đã duyệt và việc cần làm.',
];

const BENEFITS = [
  ['Thấy rõ vì sao thiếu tiền', 'Khoản nào đến hạn trước khi tiền về, và khoảng chênh kéo dài bao lâu.'],
  ['Phương án rẻ nhất', 'Mọi con số do bộ máy quy tắc của ngân hàng tính, kèm nguồn và quy tắc áp dụng.'],
  ['RM duyệt trước khi bạn nhận', 'Bạn chỉ thấy bản đã được chuyên viên duyệt, không thấy bản nháp.'],
] as const;

const PREPARE = [
  'Hợp đồng hoặc đơn hàng ghi bên trả, số tiền, ngày thu',
  'Sao kê tài khoản 12 tháng gần nhất',
  'Tờ khai thuế 12 tháng gần nhất',
  'Xác nhận của nhà cung cấp hoặc người mua',
];

const NOTICE =
  'Đây là dịch vụ tư vấn. Tạo tài khoản và nộp hồ sơ không phải đăng ký vay và không đồng nghĩa ngân hàng sẽ cho vay.';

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
  return STAFF_ENTRIES.map(([role, label, short]) => {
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
  });
}

function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper-sunken">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-paper px-4 py-3 sm:px-6 lg:px-page">
        <Link to="/welcome" className="flex items-center gap-3">
          <Logo />
          <span className="text-title">Tư vấn vốn lưu động</span>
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
          <h1 className="mt-4 text-display-lg sm:text-display-xl">
            Biết trước khi nào thiếu tiền, và cách vay rẻ nhất
          </h1>
          <p className="mt-5 max-w-xl text-body text-ink-soft">
            Gửi hồ sơ một lần. Chuyên viên của ngân hàng xem dòng tiền của doanh nghiệp và tư vấn kế hoạch vốn lưu động,
            kèm lý do cho từng con số.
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
          <h2 className="section-title">Hành trình của bạn, {STEPS.length} bước</h2>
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
        <h2 className="text-display-sm">Nên chuẩn bị sẵn</h2>
        <p className="mt-2 text-label text-ink-muted">
          Danh sách cụ thể phụ thuộc sản phẩm RM khuyến nghị. Chưa có đủ cũng không sao: bạn hẹn ngày nộp rồi bổ sung
          sau.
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
            <h1 className="text-display-md">Tạo tài khoản cho doanh nghiệp</h1>
            <p className="mt-2 text-label text-ink-muted">
              Nhập mã số thuế của doanh nghiệp. Ngân hàng gửi mã xác minh tới liên hệ đã đăng ký với ngân hàng.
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
                    placeholder="Mã số thuế"
                    className="mt-2"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" variant="primary" size="lg" disabled={!taxCode.trim() || request.isPending}>
                    Gửi mã xác minh
                  </Button>
                  <span className="text-caption text-ink-muted">Mã gồm 6 số, dùng một lần.</span>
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
                  Sandbox chưa có SMS hay email, nên mã hiện ở đây:{' '}
                  <span className="font-mono font-medium">{sent.demo_code}</span>
                </p>
                <label className="block">
                  <span className="text-label font-medium text-ink">Mã xác minh</span>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Mã xác minh 6 số"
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
                {request.isError
                  ? errorText(request.error).includes('access code')
                    ? 'Mã truy cập không đúng hoặc còn trống.'
                    : 'Chưa có hồ sơ với mã số thuế này. Vui lòng liên hệ RM.'
                  : errorText(verify.error)}
              </p>
            )}
          </Card>
          <aside className="space-y-gutter">
            <SideCard title="Vì sao cần mã số thuế">
              <p className="text-label text-ink-soft">
                Mã số thuế chỉ dùng để tìm hồ sơ doanh nghiệp đã có ở ngân hàng, và không được lưu lại.
              </p>
            </SideCard>
            <Card tone="oat">
              <h3 className="text-label font-medium text-ink">Chưa có RM?</h3>
              <p className="mt-1 text-caption text-ink-muted">
                Ngân hàng giao RM phụ trách cho hồ sơ. RM sẽ liên hệ khi bản tư vấn sẵn sàng.
              </p>
            </Card>
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}
