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
    <main className="mx-auto max-w-md px-6 pt-24 pb-16">
      <Logo />
      <h1 className="display mt-5 text-3xl">Tư vấn vốn lưu động</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Đăng nhập giả lập: chọn một người dùng demo. Môi trường sandbox không có danh tính thật.
      </p>
      {codeRequired && (
        <label className="mt-8 block text-sm">
          <span className="font-medium">Mã truy cập</span>
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="current-password"
            className="field mt-1.5"
          />
        </label>
      )}
      {signIn.isError && (
        <p className="mt-2 text-sm text-rose-ink">
          {codeRequired ? 'Mã truy cập không đúng hoặc còn trống.' : `Chưa đăng nhập được: ${errorText(signIn.error)}`}
        </p>
      )}
      <h2 className="section-title mt-8">Người dùng demo</h2>
      <ul className="mt-3 space-y-2">
        {users.data?.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              onClick={() => signIn.mutate({ body: { user_id: u.id, access_code: codeRequired ? code : undefined } })}
              className="card flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-paper-sunken"
            >
              <span className="flex-1 font-medium">{u.name}</span>
              <span className="chip">{ROLE_LABELS[u.role]}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
