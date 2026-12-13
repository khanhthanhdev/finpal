import { type DemoUser, signOutMutation } from '@h4b/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { ROLE_LABELS } from '../format';

export function AppLayout({ me }: { me: DemoUser }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signOut = useMutation({
    ...signOutMutation(),
    onSuccess: () => {
      queryClient.clear();
      navigate({ to: '/login' });
    },
  });

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-6">
          <Link to="/" className="font-semibold text-emerald-700">
            Tư vấn vốn lưu động
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span>
              {me.name} <span className="text-slate-500">· {ROLE_LABELS[me.role]}</span>
            </span>
            <button type="button" onClick={() => signOut.mutate({})} className="text-slate-500 hover:text-slate-900">
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-6">
        <Outlet />
      </main>
    </div>
  );
}
