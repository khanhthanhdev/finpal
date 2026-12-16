import { getSignInOptionsOptions, listDemoUsersOptions, signInMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { errorText } from '../caseCache';
import { ROLE_LABELS } from '../format';
import { Logo } from './AppLayout';

export function LoginPage() {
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
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper-sunken px-4 py-12">
      <div className="flex flex-col items-center text-center">
        <Logo />
        <h1 className="display mt-4 text-2xl sm:text-3xl">Tư vấn vốn lưu động</h1>
        <p className="mt-1.5 text-sm text-ink-muted">Hệ thống hỗ trợ tư vấn vốn lưu động cho doanh nghiệp SME</p>
      </div>

      <section className="card mt-6 w-full max-w-md p-6 shadow-float sm:p-7">
        <p className="text-sm text-ink-muted">
          Đăng nhập giả lập: chọn một người dùng demo để tiếp tục vào không gian làm việc.
        </p>

        {codeRequired && (
          <label className="mt-5 block text-sm">
            <span className="font-medium text-ink">Mã truy cập</span>
            <input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="current-password"
              placeholder="Nhập mã truy cập"
              className="field mt-1.5"
            />
          </label>
        )}

        {signIn.isError && (
          <p className="mt-3 rounded-xl bg-rose px-3 py-2 text-sm text-rose-ink">
            {codeRequired
              ? 'Mã truy cập không đúng hoặc còn trống.'
              : `Chưa đăng nhập được: ${errorText(signIn.error)}`}
          </p>
        )}

        <h2 className="section-title mt-6">Người dùng demo</h2>
        <ul className="mt-3 space-y-2">
          {users.isPending && <li className="py-3 text-sm text-ink-muted">Đang tải danh sách…</li>}
          {users.data?.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                disabled={signIn.isPending}
                onClick={() => signIn.mutate({ body: { user_id: u.id, access_code: codeRequired ? code : undefined } })}
                className="group flex w-full items-center gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-paper-sunken disabled:opacity-50"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand text-xs font-medium text-ink-soft">
                  {u.name.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{u.name}</span>
                </span>
                <span className="chip">{ROLE_LABELS[u.role]}</span>
                <span
                  aria-hidden="true"
                  className="text-sm text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                >
                  →
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-5 text-center text-xs text-ink-faint">Môi trường sandbox · dữ liệu và danh tính giả lập</p>
    </main>
  );
}
