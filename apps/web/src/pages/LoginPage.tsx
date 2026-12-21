import { getSignInOptionsOptions, listDemoUsersOptions, signInMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { errorText } from '../caseCache';
import { ROLE_LABELS } from '../format';
import { BADGE_TONES } from '../tokens';
import { Badge } from '../ui/Badge';
import { Card, cardClass } from '../ui/Card';
import { Input } from '../ui/Input';
import { Logo } from './AppLayout';

export function LoginPage({ only }: { only?: string }) {
  const users = useQuery(listDemoUsersOptions());
  const options = useQuery(getSignInOptionsOptions());
  const codeRequired = options.data?.access_code_required ?? false;
  const [code, setCode] = useState('');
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
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper-sunken px-4 py-16">
      <div className="flex max-w-xl flex-col items-center text-center">
        <Logo large />
        <p className="eyebrow mt-8">Sandbox · Doanh nghiệp SME</p>
        <h1 className="mt-3 text-display-lg sm:text-display-xl">Finpal</h1>
        <p className="mt-2 text-title text-ink-soft">Your Finance Partner</p>
        <p className="mt-4 text-body text-ink-soft">Hệ thống hỗ trợ tư vấn vốn lưu động cho doanh nghiệp SME</p>
      </div>

      <Card padding="lg" radius="panel" className="mt-10 w-full max-w-md shadow-float">
        <p className="text-label text-ink-muted">
          Đăng nhập giả lập: chọn một người dùng demo để tiếp tục vào không gian làm việc.
        </p>

        {codeRequired && (
          <label className="mt-6 block">
            <span className="text-label font-medium text-ink">Mã truy cập</span>
            <Input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="current-password"
              placeholder="Nhập mã truy cập"
              className="mt-2"
            />
          </label>
        )}

        {signIn.isError && (
          <p className={`mt-4 rounded-control px-3.5 py-2.5 text-label ${BADGE_TONES.danger}`}>
            {codeRequired
              ? 'Mã truy cập không đúng hoặc còn trống.'
              : `Chưa đăng nhập được: ${errorText(signIn.error)}`}
          </p>
        )}

        <h2 className="eyebrow mt-8">Người dùng demo</h2>
        <ul className="mt-3 space-y-2">
          {users.isPending && <li className="py-3 text-label text-ink-muted">Đang tải danh sách…</li>}
          {users.data
            ?.filter((u) => !only || u.id === only)
            .map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  disabled={signIn.isPending}
                  onClick={() =>
                    signIn.mutate({ body: { user_id: u.id, access_code: codeRequired ? code : undefined } })
                  }
                  className={`group flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-paper disabled:opacity-50 ${cardClass({ tone: 'oat', padding: 'none', interactive: true })}`}
                >
                  <span className="grid size-control-sm shrink-0 place-items-center rounded-full bg-paper text-caption font-medium text-ink-soft shadow-tile">
                    {u.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-label font-medium text-ink">{u.name}</span>
                  <Badge>{ROLE_LABELS[u.role]}</Badge>
                  <span
                    aria-hidden="true"
                    className="text-label text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  >
                    →
                  </span>
                </button>
              </li>
            ))}
        </ul>
      </Card>

      <p className="mt-6 text-label text-ink-muted">
        Doanh nghiệp chưa có tài khoản?{' '}
        <Link to="/signup" className="font-medium text-ink underline decoration-dotted underline-offset-4">
          Tạo tài khoản bằng mã số thuế
        </Link>
      </p>

      <p className="mt-8 text-center text-caption text-ink-muted">Môi trường sandbox · dữ liệu và danh tính giả lập</p>
    </main>
  );
}
