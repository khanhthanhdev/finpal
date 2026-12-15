import { getSignInOptionsOptions, listDemoUsersOptions, signInMutation } from '@h4b/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { errorText } from '../caseCache';
import { ROLE_LABELS } from '../format';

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
    <main className="mx-auto mt-24 max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-xl font-semibold">Tư vấn vốn lưu động</h1>
      <p className="mt-1 text-sm text-slate-500">
        Đăng nhập giả lập: chọn một người dùng demo. Môi trường sandbox không có danh tính thật.
      </p>
      {codeRequired && (
        <label className="mt-6 block text-sm">
          <span className="font-medium">Mã truy cập</span>
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="current-password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
      )}
      {signIn.isError && (
        <p className="mt-2 text-sm text-red-600">
          {codeRequired ? 'Mã truy cập không đúng hoặc còn trống.' : `Chưa đăng nhập được: ${errorText(signIn.error)}`}
        </p>
      )}
      <ul className="mt-6 space-y-2">
        {users.data?.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              onClick={() => signIn.mutate({ body: { user_id: u.id, access_code: codeRequired ? code : undefined } })}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-emerald-500 hover:bg-emerald-50"
            >
              <span className="font-medium">{u.name}</span>
              <span className="text-xs text-slate-500">{ROLE_LABELS[u.role]}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
